// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { AGENT_STORE_KEY, listAgents, saveAgent } from "../ui/src/lib/agent-store";
import { createAgentDraft, type Agent } from "../ui/src/lib/agent";

function agent(): Agent {
  const draft = createAgentDraft();
  return { ...draft, identity: { ...draft.identity, name: "Ada", role: "Code helper" }, id: "agent-1", createdAt: "2026-12-04T12:00:00.000Z" };
}

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

it("returns an empty library when storage is missing", () => {
  expect(listAgents()).toEqual([]);
});

it.each(["{broken", "null", "{}", "true", '"agent"', "[null]", '[{"id":"incomplete"}]'])("ignores corrupt storage: %s", (value) => {
  localStorage.setItem(AGENT_STORE_KEY, value);
  expect(listAgents()).toEqual([]);
});

it.each([
  ["identity", { name: " ", role: "", color: "blue" }],
  ["identity", { name: "Ada", role: "", color: "unknown" }],
  ["backend", { id: "missing", model: "unknown" }],
  ["backend", { id: "claude", model: "gpt-4.1" }],
  ["harness", { ...createAgentDraft().harness, always: 7 }],
  ["skills", ["review", "missing"]],
  ["skills", ["review", "review"]],
  ["memory", { categories: {}, seed: "" }],
  ["memory", { ...createAgentDraft().memory, seed: null }],
  ["tools", { ...createAgentDraft().tools, github: { enabled: true, permission: "full" } }],
  ["tools", { ...createAgentDraft().tools, canvas: { enabled: true, permission: "write" } }],
  ["tools", { ...createAgentDraft().tools, files: { enabled: true, directory: null } }],
  ["tools", { ...createAgentDraft().tools, web: { enabled: "yes" } }],
  ["tools", { ...createAgentDraft().tools, terminal: { enabled: true, permission: "unknown", allowedCommands: "" } }],
  ["createdAt", "yesterday"],
  ["id", ""],
])("validates stored %s values", (key, value) => {
  localStorage.setItem(AGENT_STORE_KEY, JSON.stringify([{ ...agent(), [key as string]: value }]));
  expect(listAgents()).toEqual([]);
});

it("rejects mixed valid and corrupt entries and duplicate ids", () => {
  for (const entries of [[agent(), null], [agent(), agent()]]) {
    localStorage.setItem(AGENT_STORE_KEY, JSON.stringify(entries));
    expect(listAgents()).toEqual([]);
  }
});

it("saves all settings, keeps insertion order, and reads fresh data on each call", () => {
  const first = agent();
  first.skills = ["testing", "debug", "review"];
  first.harness = { does: "Build.", always: "Test.", never: "Guess.", communicates: "Clearly." };
  first.memory.categories.domain = true;
  first.memory.seed = "A course project.";
  first.tools.github = { enabled: true, permission: "write" };
  first.tools.terminal = { enabled: true, permission: "allowed", allowedCommands: "npm test\nnpm run build" };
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

it("recovers from corrupt data on the next save", () => {
  localStorage.setItem(AGENT_STORE_KEY, "broken");
  saveAgent(agent());
  expect(listAgents()).toEqual([agent()]);
});

it("returns an empty library if storage cannot be read", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Unavailable"); });
  expect(listAgents()).toEqual([]);
});

it("reports a failed write and does not claim it was saved", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
  expect(() => saveAgent(agent())).toThrow();
  expect(listAgents()).toEqual([]);
});

it("rejects an invalid agent before writing", () => {
  expect(() => saveAgent({ ...agent(), identity: { name: "", role: "", color: "blue" } })).toThrow();
  expect(localStorage.getItem(AGENT_STORE_KEY)).toBeNull();
});
