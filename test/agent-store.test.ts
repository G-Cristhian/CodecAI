// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { listAgents, saveAgent, StorageWriteError } from "../ui/src/lib/agent-store";
import { AGENT_STORE_KEY } from "../ui/src/lib/storage-keys";
import { createAgentDraft, type Agent } from "../ui/src/lib/agent";

function agent(): Agent {
  const draft = createAgentDraft();
  return { ...draft, identity: { ...draft.identity, name: "Ada", role: "Code helper" }, id: "agent-1", createdAt: "2026-12-04T12:00:00.000Z" };
}

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

it("returns an empty library when storage is missing", () => {
  expect(listAgents()).toEqual([]);
});

it.each(["{broken", "null", '[null,{"id":"incomplete"}]'])("leaves unusable stored data untouched until a save: %s", (raw) => {
  localStorage.setItem(AGENT_STORE_KEY, raw);
  expect(listAgents()).toEqual([]);
  expect(localStorage.getItem(AGENT_STORE_KEY)).toBe(raw);
  saveAgent(agent());
  expect(listAgents()).toEqual([agent()]);
});

it("recovers each entry and retains valid agents when saving beside damaged entries", () => {
  const valid = agent();
  const partial = { id: "partial", identity: { name: "Recovered" }, backend: { id: "codex", model: "retired" }, harness: { does: "Keep this.", always: 7 }, skills: ["debug", "missing", "debug", "testing"], memory: { categories: { domain: true, history: "yes" } } };
  const raw = JSON.stringify([valid, null, partial, { id: "missing-name" }, { id: " ", identity: { name: "No id" } }, { id: "empty-name", identity: { name: " " } }]);
  localStorage.setItem(AGENT_STORE_KEY, raw);
  const recovered = listAgents();
  expect(recovered).toHaveLength(2);
  expect(recovered[0]).toEqual(valid);
  expect(recovered[1]).toEqual({
    ...createAgentDraft(), id: "partial", createdAt: new Date(0).toISOString(),
    identity: { name: "Recovered", role: "", color: "blue" },
    backend: { id: "codex", model: "gpt-5-codex" },
    harness: { ...createAgentDraft().harness, does: "Keep this." },
    skills: ["debug", "testing"],
    memory: { ...createAgentDraft().memory, categories: { ...createAgentDraft().memory.categories, domain: true } },
  });
  expect(localStorage.getItem(AGENT_STORE_KEY)).toBe(raw);
  const next = { ...agent(), id: "new" };
  expect(saveAgent(next)).toEqual([...recovered, next]);
  expect(listAgents()).toEqual([...recovered, next]);
});

it("repairs malformed fields and migrates old tool settings without enabling a disabled terminal", () => {
  localStorage.setItem(AGENT_STORE_KEY, JSON.stringify([{
    ...agent(), identity: { name: "Ada", role: null, color: "unknown" }, backend: { id: "missing", model: "unknown" },
    tools: { github: { enabled: true, permission: "full" }, canvas: { enabled: true, permission: "read" }, files: { enabled: "yes", directory: 123 }, web: null, terminal: { enabled: false, permission: "full", allowedCommands: "npm test" } },
  }]));
  expect(listAgents()[0]).toMatchObject({
    identity: { name: "Ada", role: "", color: "blue" }, backend: createAgentDraft().backend,
    tools: { ...createAgentDraft().tools, github: { enabled: true, permission: "read" }, canvas: { enabled: true }, terminal: { permission: "none", allowedCommands: "npm test" } },
  });
  expect(listAgents()[0].tools.canvas).not.toHaveProperty("permission");
  expect(listAgents()[0].tools.terminal).not.toHaveProperty("enabled");
});

it("keeps usable entries even when stored ids are duplicated", () => {
  const entries = [agent(), { ...agent(), identity: { ...agent().identity, name: "Another agent" } }];
  localStorage.setItem(AGENT_STORE_KEY, JSON.stringify(entries));
  const next = { ...agent(), id: "new" };
  expect(saveAgent(next)).toEqual([...entries, next]);
});

it("saves all settings, keeps insertion order, and reads fresh data on each call", () => {
  const first = agent();
  first.skills = ["testing", "debug", "review"];
  first.harness = { does: "Build.", always: "Test.", never: "Guess.", communicates: "Clearly." };
  first.memory.categories.domain = true;
  first.memory.seed = "A course project.";
  first.tools.github = { enabled: true, permission: "write" };
  first.tools.terminal = { permission: "allowed", allowedCommands: "npm test\nnpm run build" };
  const second = { ...agent(), id: "agent-2" };
  expect(saveAgent(first)).toEqual([first]);
  expect(saveAgent(second)).toEqual([first, second]);
  const listed = listAgents();
  expect(listed).toEqual([first, second]);
  listed[0].identity.name = "Only changed in memory";
  expect(listAgents()[0].identity.name).toBe("Ada");
  const updated = { ...first, identity: { ...first.identity, name: "Ada 2" } };
  expect(saveAgent(updated)).toEqual([updated, second]);
});

it("does not overwrite an existing library when a storage read fails", () => {
  saveAgent(agent());
  const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Unavailable"); });
  expect(listAgents()).toEqual([]);
  expect(() => saveAgent({ ...agent(), id: "new" })).toThrow("Unavailable");
  read.mockRestore();
  expect(listAgents()).toEqual([agent()]);
});

it("reports only write failures as StorageWriteError and keeps existing data", () => {
  saveAgent(agent());
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
  expect(() => saveAgent({ ...agent(), id: "new" })).toThrow(StorageWriteError);
  expect(listAgents()).toEqual([agent()]);
});

it("rejects an agent without a usable name before writing", () => {
  expect(() => saveAgent({ ...agent(), identity: { name: "", role: "", color: "blue" } })).toThrow();
  expect(localStorage.getItem(AGENT_STORE_KEY)).toBeNull();
});
