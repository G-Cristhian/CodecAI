import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AgentFileStore } from "../src/agent-files.js";
import { createAgentDraft, type Agent } from "../src/agents/agent.js";
import { harnessToConfig } from "../src/agents/harness-config.js";
import { draft, fakeKeychain } from "./agent-fixtures.js";

let root: string;
let store: AgentFileStore;
let keychain: ReturnType<typeof fakeKeychain>;
const files = ["identity.json", "backend.json", "harness.md", "skills.json", "tools.json", "memory/config.json"];
const path = (id: string, file = "") => join(root, "agents", id, file);
const readJson = async (id: string, file: string) => JSON.parse(await fs.readFile(path(id, file), "utf8"));

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), "codecai-store-"));
  keychain = fakeKeychain();
  store = new AgentFileStore(root, keychain);
  await store.initialize();
});
afterEach(async () => { vi.restoreAllMocks(); await fs.rm(root, { recursive: true, force: true }); });

it("returns an empty library when agents are missing and initializes both directories idempotently", async () => {
  await store.initialize();
  expect(await fs.readdir(root)).toEqual(["agents", "projects"]);
  expect(await fs.readdir(join(root, "projects"))).toEqual([]);
  await fs.rm(join(root, "agents"), { recursive: true });
  expect(await store.list()).toEqual([]);
  expect(await fs.readdir(root)).toEqual(["projects"]);
});

it("creates every human-readable file and reads the same settings on startup", async () => {
  const input = draft();
  input.skills = ["testing", "debug", "review"];
  input.harness = { does: "Build.\n## Other\n", always: "Test.", never: "Guess.", communicates: "Clearly.\n" };
  input.memory.categories.domain = true;
  input.memory.seed = "A course project.";
  input.tools.github = { enabled: true, permission: "write" };
  input.tools.terminal = { permission: "allowed", allowedCommands: "npm test\nnpm run build" };
  const agent = await store.save(input);
  expect(agent.id).toBe("ada");
  expect(Number.isFinite(Date.parse(agent.createdAt))).toBe(true);
  expect(await fs.readdir(path(agent.id), { recursive: true })).toEqual(expect.arrayContaining([...files, "memory"]));
  expect(await readJson(agent.id, "identity.json")).toEqual({ ...input.identity, createdAt: agent.createdAt });
  expect(await readJson(agent.id, "backend.json")).toEqual({ ...input.backend, apiKey: null });
  expect(await fs.readFile(path(agent.id, "harness.md"), "utf8")).toBe(harnessToConfig(input.harness));
  expect(await readJson(agent.id, "skills.json")).toEqual(input.skills);
  expect(await readJson(agent.id, "tools.json")).toEqual(input.tools);
  expect(await readJson(agent.id, "memory/config.json")).toEqual(input.memory);
  for (const file of files.filter((name) => name.endsWith(".json"))) {
    const contents = await fs.readFile(path(agent.id, file), "utf8");
    expect(contents).toBe(JSON.stringify(JSON.parse(contents), null, 2) + "\n");
  }
  expect(await new AgentFileStore(root, keychain).list()).toEqual([agent]);
  const listed = await store.list();
  listed[0].identity.name = "Only changed in memory";
  expect((await store.list())[0].identity.name).toBe("Ada");
});

it.each(["{broken", "null", "[]"])("recovers corrupt files without changing or removing anything: %s", async (raw) => {
  const agent = await store.save(draft());
  await fs.writeFile(path(agent.id, "tools.json"), raw);
  await fs.rm(path(agent.id, "backend.json"));
  await fs.writeFile(path(agent.id, "harness.md"), "Incomplete instructions");
  await fs.mkdir(path("nameless"));
  await fs.writeFile(path("nameless", "identity.json"), '{"role":"No name"}');
  await fs.mkdir(path(".tmp-interrupted"));
  await fs.writeFile(path(".tmp-interrupted", "identity.json"), '{"name":"Hidden"}');
  const write = vi.spyOn(fs, "writeFile");
  const remove = vi.spyOn(fs, "rm");
  expect(await store.list()).toEqual([agent]);
  expect(write).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect(await fs.readFile(path(agent.id, "tools.json"), "utf8")).toBe(raw);
  expect(await fs.readdir(join(root, "agents"))).toEqual([".tmp-interrupted", "ada", "nameless"]);
});

it("recovers fields independently with the existing recovery rules", async () => {
  const valid = await store.save(draft());
  const partial = await store.save(draft("Recovered"));
  await fs.writeFile(path(partial.id, "identity.json"), '{"name":"Recovered","role":null,"color":"unknown"}');
  await fs.writeFile(path(partial.id, "backend.json"), '{"id":"codex","model":"retired"}');
  await fs.writeFile(path(partial.id, "skills.json"), '["debug","missing","debug","testing"]');
  await fs.writeFile(path(partial.id, "memory/config.json"), '{"categories":{"domain":true,"history":"yes"}}');
  await fs.writeFile(path(partial.id, "tools.json"), JSON.stringify({
    github: { enabled: true, permission: "full" }, canvas: { enabled: true, permission: "read" },
    files: { enabled: "yes", directory: 123 }, web: null,
    terminal: { enabled: false, permission: "full", allowedCommands: "npm test" },
  }));
  const recovered = (await store.list())[0];
  expect(recovered).toEqual({
    ...createAgentDraft(), id: partial.id, createdAt: new Date(0).toISOString(), hasApiKey: false,
    identity: { name: "Recovered", role: "", color: "blue" }, backend: { id: "codex", model: "gpt-5-codex" },
    skills: ["debug", "testing"],
    memory: { ...createAgentDraft().memory, categories: { ...createAgentDraft().memory.categories, domain: true } },
    tools: { ...createAgentDraft().tools, github: { enabled: true, permission: "read" }, canvas: { enabled: true }, terminal: { permission: "none", allowedCommands: "npm test" } },
  });
  expect((await store.list())[1]).toEqual(valid);
  await store.save(draft("New"));
  expect((await store.list())[0]).toEqual(recovered);
});

it("sorts by creation time and uses folder names as ids even if identity files have duplicate ids", async () => {
  const first = await store.save(draft("Zulu"));
  const second = await store.save(draft("Alpha"));
  await fs.writeFile(path(first.id, "identity.json"), JSON.stringify({ ...first.identity, id: "duplicate", createdAt: "2026-01-01" }));
  await fs.writeFile(path(second.id, "identity.json"), JSON.stringify({ ...second.identity, id: "duplicate", createdAt: "2026-02-01" }));
  expect((await store.list()).map((agent) => agent.id)).toEqual(["zulu", "alpha"]);
});

it("updates only changed files via temp-file renames and keeps the folder and creation date", async () => {
  const agent = await store.save(draft());
  const timestamps = await Promise.all(files.map(async (file) => (await fs.stat(path(agent.id, file))).mtimeMs));
  const write = vi.spyOn(fs, "writeFile");
  const rename = vi.spyOn(fs, "rename");
  expect(await store.save(agent)).toEqual(agent);
  expect(write).not.toHaveBeenCalled();
  const updated = { ...agent, identity: { ...agent.identity, name: "New name" }, createdAt: "2020-01-01" };
  expect(await store.save(updated)).toEqual({ ...updated, createdAt: agent.createdAt });
  expect(write).toHaveBeenCalledTimes(1);
  expect(rename).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(".tmp-"), path(agent.id, "identity.json"));
  expect(await fs.readdir(join(root, "agents"))).toEqual([agent.id]);
  for (const [index, file] of files.entries()) {
    if (file !== "identity.json") expect((await fs.stat(path(agent.id, file))).mtimeMs).toBe(timestamps[index]);
  }
});

it.each([
  ["  Ada  Lovelace!! -- ", "ada-lovelace"], ["A/B.C_1", "abc1"], ["---", "agent"], ["你好 ✨", "agent"],
])("derives the slug for %s", async (name, slug) => {
  expect((await store.save(draft(name))).id).toBe(slug);
});

it("serializes concurrent creates and allocates -2 and -3 even when occupied folders are nameless", async () => {
  await fs.mkdir(path("ada"));
  const agents = await Promise.all([store.save(draft()), store.save(draft()), store.save(draft())]);
  expect(agents.map((agent) => agent.id)).toEqual(["ada-2", "ada-3", "ada-4"]);
});

it.each(["..", "../outside", "a/b", "/tmp/outside", "C:\\outside", "a\\b", "", "-ada", "ada--2", "ada\n", "ada\r"])("rejects unsafe ids before saving or deleting: %s", async (id) => {
  const saved = await store.save(draft());
  await expect(store.save({ ...saved, id })).rejects.toMatchObject({ code: "invalid" });
  await expect(store.delete(id)).rejects.toMatchObject({ code: "invalid" });
  expect(await store.list()).toEqual([saved]);
});

it("rejects invalid drafts and unknown update ids without writing", async () => {
  await expect(store.save(draft(" "))).rejects.toMatchObject({ code: "invalid" });
  await expect(store.save({ ...draft(), id: "missing", createdAt: new Date().toISOString(), hasApiKey: false })).rejects.toMatchObject({ code: "invalid" });
  await expect(store.save({ ...draft(), backend: { id: "claude", model: "missing" } })).rejects.toMatchObject({ code: "invalid" });
  expect(await fs.readdir(join(root, "agents"))).toEqual([]);
});

it("stores keys only in the keychain, preserves them without a new key, and returns only hasApiKey", async () => {
  const secret = "private-api-key-for-test";
  const agent = await store.save(draft(), secret);
  expect(keychain.set).toHaveBeenCalledWith(agent.id, secret);
  expect(await readJson(agent.id, "backend.json")).toEqual({ ...agent.backend, apiKey: "keychain" });
  expect(agent.hasApiKey).toBe(true);
  const updated = await store.save({ ...agent, hasApiKey: false, skills: ["debug"] }, "");
  expect(updated.hasApiKey).toBe(true);
  expect(keychain.set).toHaveBeenCalledTimes(1);
  expect(keychain.get).not.toHaveBeenCalled();
  expect(JSON.stringify(await store.list())).not.toContain(secret);
  for (const file of files) expect(await fs.readFile(path(agent.id, file), "utf8")).not.toContain(secret);
  await store.save(updated, "replacement-key");
  expect(keychain.get(agent.id)).toBe("replacement-key");
});

it.each(["unavailable", "failure"])("fails before writing when the keychain is %s but permits a save without a key", async (mode) => {
  const saved = await store.save(draft());
  const write = vi.spyOn(fs, "writeFile");
  if (mode === "unavailable") keychain.available.mockReturnValue(false);
  else keychain.set.mockImplementation(() => { throw new Error("secret tool private output"); });
  await expect(store.save(draft("New"), "secret")).rejects.toMatchObject({ code: "keychain", message: "keychain" });
  await expect(store.save({ ...saved, skills: ["debug"] }, "secret")).rejects.toMatchObject({ code: "keychain" });
  expect(write).not.toHaveBeenCalled();
  expect(await fs.readdir(join(root, "agents"))).toEqual([saved.id]);
  expect(await store.list()).toEqual([saved]);
  await store.save(draft("No key"));
  expect(await store.list()).toHaveLength(2);
});

it("deletes the folder before removing its keychain entry, tolerating keychain cleanup failures", async () => {
  const saved = await store.save(draft(), "secret");
  await store.delete(saved.id);
  expect(await fs.readdir(join(root, "agents"))).toEqual([]);
  expect(keychain.delete).toHaveBeenCalledWith(saved.id);
  expect(keychain.get(saved.id)).toBeUndefined();
  const other = await store.save(draft());
  keychain.delete.mockImplementation(() => { throw new Error("Unavailable"); });
  await expect(store.delete(other.id)).resolves.toBeUndefined();
  expect(await store.list()).toEqual([]);
});

it("cleans up failed creates, rolls back the new key, and lets the queue continue", async () => {
  const rename = vi.spyOn(fs, "rename").mockRejectedValueOnce(new Error("private path"));
  await expect(store.save(draft(), "secret")).rejects.toMatchObject({ code: "storage", message: "storage" });
  expect(await store.list()).toEqual([]);
  expect(await fs.readdir(join(root, "agents"))).toEqual([]);
  expect(keychain.get("ada")).toBeUndefined();
  rename.mockRestore();
  expect((await store.save(draft())).id).toBe("ada");
});

it("does not truncate an existing file when an atomic update fails", async () => {
  const saved = await store.save(draft());
  vi.spyOn(fs, "rename").mockRejectedValueOnce(new Error("private path"));
  await expect(store.save({ ...saved, identity: { ...saved.identity, name: "Changed" } })).rejects.toMatchObject({ code: "storage" });
  expect(await store.list()).toEqual([saved]);
  expect(await fs.readdir(path(saved.id))).not.toEqual(expect.arrayContaining([expect.stringContaining(".tmp-")]));
});

it("does not overwrite existing data after a read failure", async () => {
  const saved = await store.save(draft());
  const read = vi.spyOn(fs, "readFile").mockRejectedValueOnce(Object.assign(new Error("private path"), { code: "EACCES" }));
  await expect(store.save(saved)).rejects.toMatchObject({ code: "storage" });
  read.mockRestore();
  expect(await store.list()).toEqual([saved]);
});

it("skips folder links and refuses writes through a linked memory directory", async () => {
  const saved = await store.save(draft());
  await fs.symlink(path(saved.id), path("linked"), "dir");
  expect(await store.list()).toEqual([saved]);
  await expect(store.delete("linked")).rejects.toMatchObject({ code: "storage" });
  await fs.rm(path(saved.id, "memory"), { recursive: true });
  await fs.symlink(join(root, "projects"), path(saved.id, "memory"), "dir");
  await expect(store.save(saved)).rejects.toMatchObject({ code: "storage" });
  expect(await fs.readdir(join(root, "projects"))).toEqual([]);
});

it("hides a complete staging folder until its final rename", async () => {
  let entered!: () => void;
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { entered = resolve; });
  const paused = new Promise<void>((resolve) => { release = resolve; });
  const rename = fs.rename;
  vi.spyOn(fs, "rename").mockImplementationOnce(async (from, to) => {
    entered();
    await paused;
    await rename(from, to);
  });
  const saving = store.save(draft());
  try {
    await ready;
    const folders = await fs.readdir(join(root, "agents"));
    expect(folders).toHaveLength(1);
    expect(folders[0]).toMatch(/^\.tmp-/);
    expect(await new AgentFileStore(root, keychain).list()).toEqual([]);
  } finally { release(); }
  expect(await store.list()).toEqual([await saving]);
});

it.each([
  ["backend.json", (agent: Agent) => { agent.backend = { id: "codex", model: "gpt-5.1-codex" }; }],
  ["harness.md", (agent: Agent) => { agent.harness.does = "Updated instructions."; }],
  ["skills.json", (agent: Agent) => { agent.skills = ["debug", "testing"]; }],
  ["tools.json", (agent: Agent) => { agent.tools.web.enabled = true; }],
  ["memory/config.json", (agent: Agent) => { agent.memory.seed = "Updated context."; }],
] as const)("updates only %s when its content changes", async (file, change) => {
  const saved = await store.save(draft());
  change(saved);
  const rename = vi.spyOn(fs, "rename");
  const write = vi.spyOn(fs, "writeFile");
  expect(await store.save(saved)).toEqual(saved);
  expect(rename).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(".tmp-"), path(saved.id, file));
  expect(write).toHaveBeenCalledTimes(1);
  expect(await store.list()).toEqual([saved]);
});

it("does not publish a new key reference if another updated file cannot be written", async () => {
  const saved = await store.save(draft());
  vi.spyOn(fs, "rename").mockRejectedValueOnce(new Error("private path"));
  await expect(store.save({ ...saved, skills: ["debug"] }, "secret")).rejects.toMatchObject({ code: "storage" });
  expect((await store.list())[0].hasApiKey).toBe(false);
  expect(await readJson(saved.id, "backend.json")).toEqual({ ...saved.backend, apiKey: null });
  expect(keychain.get(saved.id)).toBeUndefined();
});

it("restores the previous key if a replacement save fails", async () => {
  const saved = await store.save(draft(), "original-key");
  vi.spyOn(fs, "rename").mockRejectedValueOnce(new Error("private path"));
  await expect(store.save({ ...saved, skills: ["debug"] }, "new-key")).rejects.toMatchObject({ code: "storage" });
  expect(await store.list()).toEqual([saved]);
  expect(keychain.get(saved.id)).toBe("original-key");
});

it("keeps the key when folder deletion fails", async () => {
  const saved = await store.save(draft(), "secret");
  vi.spyOn(fs, "rm").mockRejectedValueOnce(new Error("private path"));
  await expect(store.delete(saved.id)).rejects.toMatchObject({ code: "storage" });
  expect(keychain.delete).not.toHaveBeenCalled();
  expect(await store.list()).toEqual([saved]);
});
