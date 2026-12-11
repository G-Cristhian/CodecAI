import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AgentFileStore } from "../src/agent-files.js";
import { draft, fakeKeychain } from "./agent-fixtures.js";
import { TeamFileStore } from "../src/team-files.js";
import { ITEM_TYPE_IDS } from "../src/item-types.js";
import { json } from "../src/safe-directory.js";
import { normalizeSavedTeam } from "../src/teams/team-validation.js";

let root: string;
let store: TeamFileStore;
let agents: AgentFileStore;
const member = { agentSlug: "ada", roleLabel: "Lead Dev" };
const input = { name: "Builders", type: "code", members: [member] };
const timestamp = "2026-01-01T00:00:00.000Z";

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), "loom-teams-"));
  agents = new AgentFileStore(root, fakeKeychain(), join(root, "home"));
  await agents.initialize();
  store = new TeamFileStore(root, (id) => agents.has(id));
  await store.initialize();
  await agents.save(draft());
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await fs.rm(root, { recursive: true, force: true });
});

it("writes only team.json with ordered keys, normalized fields and member roles", async () => {
  await agents.save(draft("Grace"));
  const saved = await store.create({
    ...input, name: "  Builders  ", description: "  Build together\n\tReview changes  ",
    members: [{ agentSlug: "ada", roleLabel: "  Lead Dev  " }, { agentSlug: "grace", roleLabel: "Code Reviewer" }],
  });
  const expected = {
    name: "Builders", type: "code", description: "Build together\n\tReview changes",
    members: [member, { agentSlug: "grace", roleLabel: "Code Reviewer" }], createdAt: saved.createdAt,
  };
  expect(saved).toEqual({ ...expected, id: "builders" });
  expect(new Date(saved.createdAt).toISOString()).toBe(saved.createdAt);
  const folder = join(root, "teams", saved.id);
  expect(await fs.readdir(folder)).toEqual(["team.json"]);
  expect(await fs.readFile(join(folder, "team.json"), "utf8")).toBe(JSON.stringify(expected, null, 2) + "\n");
  expect(await new TeamFileStore(root, (id) => agents.has(id)).list()).toEqual([saved]);
});

it.each(ITEM_TYPE_IDS)("accepts %s teams with no members and an omitted description", async (type) => {
  const saved = await store.create({ name: "Empty", type, members: [] });
  expect(saved.description).toBe("");
  expect(saved.members).toEqual([]);
  expect(await store.list()).toEqual([saved]);
});

it("keeps member rows on load after an agent is deleted", async () => {
  const saved = await store.create(input);
  await fs.rm(join(root, "agents"), { recursive: true });
  expect(await new TeamFileStore(root, (id) => agents.has(id)).list()).toEqual([saved]);
  await expect(store.create(input)).rejects.toMatchObject({ code: "invalid" });
});

it("reserves suffixes for simultaneous creates and after a restart", async () => {
  const saved = await Promise.all([store.create(input), store.create(input), store.create(input)]);
  expect(saved.map((team) => team.id)).toEqual(["builders", "builders-2", "builders-3"]);
  expect((await new TeamFileStore(root, (id) => agents.has(id)).create(input)).id).toBe("builders-4");
});

it.each(["file", "symlink", "directory"])("counts an existing %s as taken through -2 and -3", async (kind) => {
  const path = join(root, "teams", "builders");
  if (kind === "file") await fs.writeFile(path, "Keep");
  else if (kind === "symlink") await fs.symlink(join(root, "absent"), path);
  else await fs.mkdir(path);
  expect((await store.create(input)).id).toBe("builders-2");
  expect((await store.create(input)).id).toBe("builders-3");
  if (kind === "file") expect(await fs.readFile(path, "utf8")).toBe("Keep");
  else if (kind === "symlink") expect(await fs.readlink(path)).toBe(join(root, "absent"));
  else expect(await fs.readdir(path)).toEqual([]);
});

it("uses the fallback slug and preserves maximum-length slugs with suffixes", async () => {
  expect((await store.create({ ...input, name: "日本語" })).id).toBe("team");
  const first = await store.create({ ...input, name: "a".repeat(200) });
  const second = await store.create({ ...input, name: "a".repeat(200) });
  expect(first.id).toBe("a".repeat(64));
  expect(second.id).toBe("a".repeat(64) + "-2");
  expect(await store.list()).toEqual(expect.arrayContaining([first, second]));
});

it("loads sorted teams on startup, skipping broken and non-slug folders and sweeping temporary folders", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-02T00:00:00.000Z"));
  const z = await store.create({ ...input, name: "Zebra" });
  const a = await store.create({ ...input, name: "Apple" });
  vi.setSystemTime(new Date(timestamp));
  const first = await store.create({ ...input, name: "First" });
  const { id: _id, ...raw } = a;
  for (const [name, content] of Object.entries({
    broken: "{", missing: undefined, empty: "{}", "wrong-type": json({ ...raw, type: "unknown" }),
    "bad-date": json({ ...raw, createdAt: "yesterday" }), "noncanonical-date": json({ ...raw, createdAt: "2026-01-02T00:00:00Z" }),
    "extra-key": json({ ...raw, id: "extra-key" }), "bad-member": json({ ...raw, members: [{ ...member, roleLabel: "" }] }),
    ".tmp-leftover": json(raw), Uppercase: json(raw), "has space": json(raw), under_score: json(raw),
    "-leading": json(raw), "trailing-": json(raw), "two--hyphens": json(raw), ["a".repeat(65)]: json(raw),
  })) {
    const folder = join(root, "teams", name);
    await fs.mkdir(folder);
    if (content !== undefined) await fs.writeFile(join(folder, "team.json"), content);
  }
  const restarted = new TeamFileStore(root, (id) => agents.has(id));
  await restarted.initialize();
  expect(await restarted.list()).toEqual([first, a, z]);
  expect((await fs.readdir(join(root, "teams"))).some((name) => name.startsWith(".tmp-"))).toBe(false);
});

const invalidInputs = [
  null, [], "team", {}, { ...input, name: "" }, { ...input, name: "   " }, { ...input, name: 42 },
  { ...input, name: "a".repeat(201) }, { ...input, name: "Bad\nName" }, { ...input, name: "Bad\tName" },
  { ...input, name: "Bad\u0000Name" }, { ...input, name: "Bad\u007fName" },
  { ...input, type: "unknown" }, { ...input, type: "__proto__" }, { ...input, type: null },
  { ...input, extra: true }, { ...input, createdAt: timestamp }, { ...input, id: "builders" },
  { ...input, description: null }, { ...input, description: "a".repeat(20_001) },
  { ...input, description: "Bad\rLine" }, { ...input, description: "Bad\u009fLine" },
  { ...input, members: undefined }, { ...input, members: {} }, { ...input, members: [null] },
  { ...input, members: [{ ...member, agentSlug: "../ada" }] }, { ...input, members: [{ ...member, agentSlug: "Ada" }] },
  { ...input, members: [{ ...member, agentSlug: " ada" }] }, { ...input, members: [{ ...member, agentSlug: 42 }] },
  { ...input, members: [{ ...member, roleLabel: "" }] }, { ...input, members: [{ ...member, roleLabel: "  " }] },
  { ...input, members: [{ ...member, roleLabel: "Role\nLabel" }] }, { ...input, members: [{ ...member, roleLabel: "Role\tLabel" }] },
  { ...input, members: [{ ...member, roleLabel: "Role\u0080Label" }] }, { ...input, members: [{ ...member, roleLabel: "a".repeat(101) }] },
  { ...input, members: [{ agentSlug: "ada" }] }, { ...input, members: [{ roleLabel: "Lead" }] },
  { ...input, members: [{ ...member, extra: true }] }, { ...input, members: [member, { ...member, roleLabel: "Reviewer" }] },
  { ...input, members: Array.from({ length: 51 }, (_, i) => ({ agentSlug: `agent-${i}`, roleLabel: "Lead" })) },
  { ...input, members: Array(1) },
];
it.each(invalidInputs.map((value, i) => [i, value] as const))("rejects invalid input case %i before writing", async (_index, value) => {
  await expect(store.create(value)).rejects.toMatchObject({ code: "invalid" });
  expect(await fs.readdir(join(root, "teams"))).toEqual([]);
});

it("applies the same field validation to persisted teams", () => {
  for (const value of invalidInputs) {
    // createdAt is allowed on load, but all other invalid fields must still fail.
    if (value && typeof value === "object" && "createdAt" in value) continue;
    expect(() => normalizeSavedTeam({ ...value as object, createdAt: timestamp })).toThrow("invalid");
  }
});

it.each([undefined, null, "yesterday", "2026-01-01", "2026-01-01T00:00:00Z", "2026-02-30T00:00:00.000Z"])("rejects invalid saved timestamps %s", (createdAt) => {
  expect(() => normalizeSavedTeam({ ...input, createdAt })).toThrow("invalid");
});

it("accepts the field and member count limits", async () => {
  const members = Array.from({ length: 50 }, (_, i) => ({ agentSlug: `agent-${i}`, roleLabel: "r".repeat(100) }));
  await Promise.all(members.map(({ agentSlug }) => agents.save(draft(agentSlug))));
  const saved = await store.create({ ...input, name: "n".repeat(200), description: "d".repeat(20_000), members });
  expect(await store.list()).toEqual([saved]);
});

it.each(["missing", "file", "symlink", "empty folder", "broken identity"])("rejects a %s member agent as invalid without writing", async (kind) => {
  const path = join(root, "agents", "ghost");
  if (kind === "file") await fs.writeFile(path, "Not a directory");
  if (kind === "symlink") await fs.symlink(join(root, "agents", "ada"), path);
  if (kind === "empty folder" || kind === "broken identity") await fs.mkdir(path);
  if (kind === "broken identity") await fs.writeFile(join(path, "identity.json"), "{");
  await expect(store.create({ ...input, members: [{ ...member, agentSlug: "ghost" }] }))
    .rejects.toMatchObject({ code: "invalid" });
  expect(await fs.readdir(join(root, "teams"))).toEqual([]);
});

it("accepts a partially recovered agent that the library can show", async () => {
  await fs.rm(join(root, "agents", "ada", "backend.json"));
  expect((await agents.list()).map((agent) => agent.id)).toEqual(["ada"]);
  expect((await store.create(input)).members).toEqual([member]);
});

it("rejects a linked agent file and a read failure as invalid", async () => {
  const path = join(root, "agents", "ada", "identity.json");
  const identity = join(root, "identity.json");
  await fs.rename(path, identity);
  await fs.symlink(identity, path);
  await expect(store.create(input)).rejects.toMatchObject({ code: "invalid" });
  await fs.unlink(path);
  await fs.rename(identity, path);
  vi.spyOn(fs, "readFile").mockRejectedValueOnce(new Error("Read failed"));
  await expect(store.create(input)).rejects.toMatchObject({ code: "invalid" });
  expect(await fs.readdir(join(root, "teams"))).toEqual([]);
});

it("refuses a symlink in the agents parent path", async () => {
  await fs.rename(join(root, "agents"), join(root, "original-agents"));
  await fs.symlink(join(root, "original-agents"), join(root, "agents"));
  await expect(store.create(input)).rejects.toMatchObject({ code: "invalid" });
  expect(await fs.readdir(join(root, "teams"))).toEqual([]);
});

it("cleans failed writes, surfaces the original error and keeps the queue usable", async () => {
  const originalError = new Error("Disk full");
  vi.spyOn(fs, "writeFile").mockRejectedValueOnce(originalError);
  await expect(store.create(input)).rejects.toBe(originalError);
  expect(await fs.readdir(join(root, "teams"))).toEqual([]);
  expect((await store.create(input)).id).toBe("builders");
});

it("preserves a write error if cleanup fails and sweeps the temporary folder on startup", async () => {
  const originalError = new Error("Disk full");
  vi.spyOn(fs, "writeFile").mockRejectedValueOnce(originalError);
  vi.spyOn(fs, "rm").mockRejectedValueOnce(new Error("Cleanup failed"));
  await expect(store.create(input)).rejects.toBe(originalError);
  expect(await store.list()).toEqual([]);
  await new TeamFileStore(root, (id) => agents.has(id)).initialize();
  expect(await fs.readdir(join(root, "teams"))).toEqual([]);
});

it("cleans a failed rename without publishing a team", async () => {
  const error = new Error("Rename failed");
  vi.spyOn(fs, "rename").mockRejectedValueOnce(error);
  await expect(store.create(input)).rejects.toBe(error);
  expect(await fs.readdir(join(root, "teams"))).toEqual([]);
});

it("preserves a destination that appears during a write", async () => {
  const originalWrite = fs.writeFile;
  vi.spyOn(fs, "writeFile").mockImplementationOnce(async (...args) => {
    await fs.mkdir(join(root, "teams", "builders"));
    return originalWrite(...args);
  });
  await expect(store.create(input)).rejects.toMatchObject({ code: "storage" });
  expect(await fs.readdir(join(root, "teams"))).toEqual(["builders"]);
  expect(await fs.readdir(join(root, "teams", "builders"))).toEqual([]);
});

it("skips symlink folders and JSON files and refuses a linked teams root", async () => {
  const saved = await store.create(input);
  await fs.symlink(join(root, "teams", saved.id), join(root, "teams", "linked-folder"));
  await fs.mkdir(join(root, "teams", "linked-json"));
  await fs.symlink(join(root, "teams", saved.id, "team.json"), join(root, "teams", "linked-json", "team.json"));
  expect(await store.list()).toEqual([saved]);
  await fs.rename(join(root, "teams"), join(root, "original-teams"));
  await fs.symlink(join(root, "original-teams"), join(root, "teams"));
  await expect(store.initialize()).rejects.toMatchObject({ code: "storage" });
  await expect(store.list()).rejects.toMatchObject({ code: "storage" });
  await expect(store.create(input)).rejects.toMatchObject({ code: "storage" });
});

it("lists a missing directory as empty and refuses a file in its place", async () => {
  await fs.rmdir(join(root, "teams"));
  expect(await store.list()).toEqual([]);
  await fs.writeFile(join(root, "teams"), "Keep");
  await expect(store.initialize()).rejects.toMatchObject({ code: "storage" });
  await expect(store.list()).rejects.toMatchObject({ code: "storage" });
  await expect(store.create(input)).rejects.toMatchObject({ code: "storage" });
});
