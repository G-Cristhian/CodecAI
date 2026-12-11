import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProjectFileStore } from "../src/project-files.js";
import { PROJECT_FIELDS } from "../src/projects/project.js";
import { ITEM_TYPE_IDS } from "../src/item-types.js";
import { deferred } from "./agent-fixtures.js";

let root: string;
let store: ProjectFileStore;
beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), "loom-projects-"));
  store = new ProjectFileStore(root);
  await store.initialize();
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await fs.rm(root, { recursive: true, force: true });
});

const examples = {
  code: {
    fields: { description: "Build a tool\nFor teams", framework: "TypeScript", repoUrl: "any repo text", localPath: "" },
    context: "A code project.\n\n## Description\n\nBuild a tool\nFor teams\n\n## Language or framework\n\nTypeScript\n\n## GitHub repo URL\n\nany repo text",
  },
  academic: {
    fields: { course: "History", institution: "", dueDate: "2024-02-29", brief: "Read the chapter", canvasUrl: "any course text" },
    context: "An academic project.\n\n## Course name\n\nHistory\n\n## Due date\n\n2024-02-29\n\n## Assignment brief\n\nRead the chapter\n\n## Canvas URL\n\nany course text",
  },
  research: {
    fields: { question: "How does it work?", description: "", sources: "Paper one\nPaper two" },
    context: "A research project.\n\n## Research question\n\nHow does it work?\n\n## Key sources\n\nPaper one\nPaper two",
  },
  writing: {
    fields: { writingType: "blog", audience: "Beginners", description: "" },
    context: "A writing project.\n\n## Writing type\n\nBlog\n\n## Target audience\n\nBeginners",
  },
  other: {
    fields: { description: "Plan a trip" },
    context: "A general project.\n\n## Description\n\nPlan a trip",
  },
};

it.each(ITEM_TYPE_IDS)("creates all four %s outputs with ordered fields, trimming and plain Markdown", async (type) => {
  const example = examples[type];
  const saved = await store.create({ type, name: "  Sample project  ", ...example.fields, additionalContext: "  More context\nSecond line  " });
  const folder = join(root, "projects", saved.id);
  expect(await fs.readdir(folder)).toEqual(["agents.json", "context.md", "project.json", "sessions"]);
  const expected = { type, name: "Sample project", createdAt: saved.createdAt, ...example.fields, additionalContext: "More context\nSecond line" };
  expect(new Date(saved.createdAt).toISOString()).toBe(saved.createdAt);
  expect(saved).toEqual({ ...expected, id: "sample-project" });
  expect(await fs.readFile(join(folder, "project.json"), "utf8")).toBe(JSON.stringify(expected, null, 2) + "\n");
  expect(await fs.readFile(join(folder, "context.md"), "utf8")).toBe(`# Sample project\n\n${example.context}\n\n## Additional context\n\nMore context\nSecond line\n`);
  expect(await fs.readFile(join(folder, "agents.json"), "utf8")).toBe("[]\n");
  expect(await fs.readdir(join(folder, "sessions"))).toEqual([]);
  expect(await new ProjectFileStore(root).list()).toEqual([saved]);
});

it("fills missing optional fields, accepts blank dates and writing types, and skips empty context sections", async () => {
  for (const type of ITEM_TYPE_IDS) {
    const saved = await store.create({ type, name: type });
    expect(Object.entries(saved).filter(([key]) => !["id", "type", "name", "createdAt"].includes(key)).every(([, value]) => value === "")).toBe(true);
    expect(await fs.readFile(join(root, "projects", saved.id, "context.md"), "utf8")).not.toContain("## ");
  }
});

it.each(["docs", "blog", "report", "other"])("uses the %s writing display label in context", async (writingType) => {
  const saved = await store.create({ type: "writing", name: "Draft", writingType });
  const label = { docs: "Docs", blog: "Blog", report: "Report", other: "Other" }[writingType];
  expect(await fs.readFile(join(root, "projects", saved.id, "context.md"), "utf8")).toBe(`# Draft\n\nA writing project.\n\n## Writing type\n\n${label}\n`);
});

it("reserves collision suffixes inside the queue for simultaneous saves and across restarts", async () => {
  const input = { type: "other", name: "Same Name!" };
  const saved = await Promise.all([store.create(input), store.create(input), store.create(input)]);
  expect(saved.map((project) => project.id)).toEqual(["same-name", "same-name-2", "same-name-3"]);
  expect((await new ProjectFileStore(root).create(input)).id).toBe("same-name-4");
  expect(await store.list()).toHaveLength(4);
});

it("uses project as the slug fallback and leaves existing files and broken folders untouched", async () => {
  await fs.writeFile(join(root, "projects", "project"), "Keep this file");
  await fs.mkdir(join(root, "projects", "project-2"));
  expect((await store.create({ type: "other", name: "日本語" })).id).toBe("project-3");
  expect(await fs.readFile(join(root, "projects", "project"), "utf8")).toBe("Keep this file");
});

it.each(["file", "symlink"])("reserves a slug occupied by a %s and saves with the -2 suffix", async (kind) => {
  const occupied = join(root, "projects", "taken");
  const target = join(root, "target");
  if (kind === "file") await fs.writeFile(occupied, "Keep this file");
  else await fs.symlink(target, occupied);
  const saved = await store.create({ type: "other", name: "Taken" });
  expect(saved.id).toBe("taken-2");
  expect(await store.list()).toEqual([saved]);
  if (kind === "file") expect(await fs.readFile(occupied, "utf8")).toBe("Keep this file");
  else expect(await fs.readlink(occupied)).toBe(target);
});

it("skips non-slug folders while retaining maximum-length slugs and collision suffixes", async () => {
  const input = { type: "other", name: "a".repeat(100) };
  const first = await store.create(input);
  const second = await store.create(input);
  expect(first.id).toBe("a".repeat(64));
  expect(second.id).toBe("a".repeat(64) + "-2");
  for (const name of ["Uppercase", "has space", "under_score", "-leading", "trailing-", "two--hyphens", "newline\n", "a".repeat(65), "a".repeat(64) + "-word"]) {
    const folder = join(root, "projects", name);
    await fs.mkdir(folder);
    await fs.writeFile(join(folder, "project.json"), JSON.stringify(first));
  }
  expect(await store.list()).toEqual([first, second]);
});

it("lists by creation time then name and skips broken, missing, invalid and temporary entries", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-02T00:00:00.000Z"));
  const z = await store.create({ type: "other", name: "Zebra" });
  const a = await store.create({ type: "other", name: "Apple" });
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  const first = await store.create({ type: "code", name: "First" });
  for (const [name, content] of Object.entries({
    broken: "{", missing: undefined, empty: "{}", "wrong-type": JSON.stringify({ ...a, type: "unknown" }),
    "no-name": JSON.stringify({ ...a, name: "" }), "bad-date": JSON.stringify({ ...a, createdAt: "yesterday" }),
    "noncanonical-date": JSON.stringify({ ...a, createdAt: "2026-01-02T00:00:00Z" }),
    ".tmp-leftover": JSON.stringify(a),
  })) {
    const folder = join(root, "projects", name);
    await fs.mkdir(folder);
    if (content !== undefined) await fs.writeFile(join(folder, "project.json"), content);
  }
  expect(await store.list()).toEqual([first, a, z]);
});

it.each([
  null, [], "project", {}, { type: "other" }, { type: "other", name: " \n " },
  { type: "unknown", name: "Name" }, { type: "__proto__", name: "Name" },
  { type: "other", name: 42 }, { type: "other", name: "Name", description: {} },
  { type: "other", name: "Name", additionalContext: null },
  { type: "writing", name: "Name", writingType: "novel" },
])("rejects invalid input %j without creating files", async (input) => {
  await expect(store.create(input)).rejects.toMatchObject({ code: "invalid" });
  expect(await fs.readdir(join(root, "projects"))).toEqual([]);
});

it.each(["2025-02-29", "2100-02-29", "2026-04-31", "2026-13-01", "2026-00-01", "2026-01-00", "0000-01-01", "2026-1-01", "2026-01-01T00:00:00Z", "tomorrow"])("rejects the invalid due date %s", async (dueDate) => {
  await expect(store.create({ type: "academic", name: "Essay", dueDate })).rejects.toMatchObject({ code: "invalid" });
  expect(await store.list()).toEqual([]);
});

it("strips extra and other-type keys, trims every field and ignores renderer metadata", async () => {
  const saved = await store.create({
    type: "code", name: "  App  ", description: "  Notes  ", framework: "  Rust  ", localPath: "  not/a/validated/path  ", repoUrl: "  any text  ",
    additionalContext: "  More  ", dueDate: "invalid", course: 42, id: "../escape", createdAt: "yesterday", extra: true,
  });
  expect(saved).toEqual({ type: "code", name: "App", description: "Notes", framework: "Rust", localPath: "not/a/validated/path", repoUrl: "any text",
    additionalContext: "More", id: "app", createdAt: expect.any(String) });
  const raw = await fs.readFile(join(root, "projects", "app", "project.json"), "utf8");
  expect(JSON.parse(raw)).not.toHaveProperty("id");
  expect(raw).not.toMatch(/dueDate|course|extra|yesterday/);
});

it.each(["name", "framework", "description"] as const)("enforces the %s text limit after trimming", async (key) => {
  const text = "x".repeat(PROJECT_FIELDS[key].maxLength);
  const input = { type: "code", name: "Limits", [key]: text };
  expect((await store.create({ ...input, [key]: `  ${text}  ` }))[key]).toBe(text);
  await expect(store.create({ ...input, [key]: text + "x" })).rejects.toMatchObject({ code: "invalid" });
});

it("removes leftover temporary directories on startup without removing saved projects", async () => {
  const saved = await store.create({ type: "code", name: "Keep" });
  const leftover = join(root, "projects", ".tmp-interrupted");
  await fs.mkdir(join(leftover, "sessions"), { recursive: true });
  await fs.writeFile(join(leftover, "project.json"), "partial write");
  const restarted = new ProjectFileStore(root);
  await restarted.initialize();
  expect(await fs.readdir(join(root, "projects"))).toEqual([saved.id]);
  expect(await restarted.list()).toEqual([saved]);
});

it("cleans a failed write and keeps the write queue usable", async () => {
  const originalWrite = fs.writeFile;
  const originalError = new Error("Disk full");
  const write = vi.spyOn(fs, "writeFile").mockImplementationOnce(originalWrite).mockRejectedValueOnce(originalError);
  await expect(store.create({ type: "code", name: "Retry" })).rejects.toBe(originalError);
  expect(await fs.readdir(join(root, "projects"))).toEqual([]);
  write.mockRestore();
  expect((await store.create({ type: "code", name: "Retry" })).id).toBe("retry");
});

it("waits for pending file writes before cleaning a failed project", async () => {
  const paused = deferred();
  const started = deferred();
  const originalWrite = fs.writeFile;
  const originalError = new Error("Disk full");
  vi.spyOn(fs, "writeFile").mockImplementationOnce(async (...args) => {
    started.resolve();
    await paused.promise;
    return originalWrite(...args);
  }).mockRejectedValueOnce(originalError);
  const remove = vi.spyOn(fs, "rm");
  const saving = store.create({ type: "code", name: "Retry" });
  const result = expect(saving).rejects.toBe(originalError);
  try {
    await started.promise;
    expect(remove).not.toHaveBeenCalled();
  } finally { paused.resolve(); }
  await result;
  expect(await fs.readdir(join(root, "projects"))).toEqual([]);
});

it("preserves the original write error when cleanup fails and sweeps the leftover on startup", async () => {
  const originalError = new Error("Disk full");
  vi.spyOn(fs, "writeFile").mockRejectedValueOnce(originalError);
  const remove = vi.spyOn(fs, "rm").mockRejectedValueOnce(new Error("Cleanup failed"));
  await expect(store.create({ type: "other", name: "Retry" })).rejects.toBe(originalError);
  expect(remove).toHaveBeenCalledOnce();
  expect(await store.list()).toEqual([]);
  await new ProjectFileStore(root).initialize();
  expect(await fs.readdir(join(root, "projects"))).toEqual([]);
});

it("does not publish a project if the final folder rename fails", async () => {
  vi.spyOn(fs, "rename").mockRejectedValueOnce(new Error("Rename failed"));
  await expect(store.create({ type: "other", name: "Incomplete" })).rejects.toThrow("Rename failed");
  expect(await fs.readdir(join(root, "projects"))).toEqual([]);
  expect(await store.list()).toEqual([]);
});

it("preserves a destination created while the project files were being written", async () => {
  const originalWrite = fs.writeFile;
  const destination = join(root, "projects", "taken");
  vi.spyOn(fs, "writeFile").mockImplementationOnce(async (...args) => {
    await fs.mkdir(destination);
    return originalWrite(...args);
  });
  await expect(store.create({ type: "other", name: "Taken" })).rejects.toMatchObject({ code: "storage" });
  expect(await fs.readdir(destination)).toEqual([]);
  expect(await fs.readdir(join(root, "projects"))).toEqual(["taken"]);
});

it("skips symlink entries and refuses a linked projects root", async () => {
  const saved = await store.create({ type: "code", name: "Keep" });
  const external = join(root, "external");
  await fs.mkdir(external);
  await fs.writeFile(join(external, "project.json"), JSON.stringify(saved));
  await fs.symlink(external, join(root, "projects", "linked-folder"));
  await fs.mkdir(join(root, "projects", "linked-json"));
  await fs.symlink(join(external, "project.json"), join(root, "projects", "linked-json", "project.json"));
  expect(await store.list()).toEqual([saved]);
  await fs.rename(join(root, "projects"), join(root, "original"));
  await fs.symlink(external, join(root, "projects"));
  await expect(store.initialize()).rejects.toMatchObject({ code: "storage" });
  await expect(store.create({ type: "code", name: "Stop" })).rejects.toMatchObject({ code: "storage" });
  expect(await fs.readdir(external)).toEqual(["project.json"]);
});
