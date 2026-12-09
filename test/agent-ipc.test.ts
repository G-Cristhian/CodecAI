import type { IpcMainInvokeEvent, WebContents } from "electron";
import { expect, it, vi } from "vitest";
import { registerAgentHandlers } from "../src/agent-ipc.js";
import { AgentStoreError } from "../src/agent-errors.js";
import { draft } from "./agent-fixtures.js";
import type { Agent } from "../src/agents/agent.js";

function fixture() {
  const pageUrl = "file:///test-app/ui/index.html";
  const frame = { url: pageUrl + "#/agents/new" };
  const contents = { isDestroyed: vi.fn(() => false), mainFrame: frame };
  const event = { sender: contents, senderFrame: frame } as unknown as IpcMainInvokeEvent;
  const handlers = new Map<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown>();
  const ipcMain = { handle: vi.fn((name, handler) => { handlers.set(name, handler); }) };
  const agent: Agent = { ...draft(), id: "ada", createdAt: "2026-01-01", hasApiKey: false };
  const store = {
    list: vi.fn(async () => [agent]), save: vi.fn(async () => agent), delete: vi.fn(async () => {}),
  };
  registerAgentHandlers(ipcMain, contents as unknown as WebContents, pageUrl, store);
  const invoke = (channel: string, ...args: unknown[]) => handlers.get(`agents:${channel}`)!(event, ...args);
  return { event, frame, contents, agent, store, invoke };
}

it("passes validated saves, updates, deletes and list calls from the app's own main frame", async () => {
  const f = fixture();
  expect(await f.invoke("list")).toEqual({ ok: true, value: [f.agent] });
  expect(await f.invoke("save", draft(), "secret")).toEqual({ ok: true, value: f.agent });
  expect(f.store.save).toHaveBeenCalledWith(draft(), "secret");
  expect(await f.invoke("save", f.agent)).toEqual({ ok: true, value: f.agent });
  expect(await f.invoke("delete", "ada")).toEqual({ ok: true, value: undefined });
  expect(f.store.delete).toHaveBeenCalledWith("ada");
});

it.each(["unknown", "subframe", "remote", "missing", "destroyed", "bad-url"])("refuses %s senders before touching storage", async (kind) => {
  const f = fixture();
  if (kind === "unknown") Object.assign(f.event, { sender: {} });
  if (kind === "subframe") Object.assign(f.event, { senderFrame: { ...f.frame } });
  if (kind === "remote") f.frame.url = "https://example.com";
  if (kind === "bad-url") f.frame.url = "not-a-url";
  if (kind === "missing") Object.assign(f.event, { senderFrame: null });
  if (kind === "destroyed") f.contents.isDestroyed.mockReturnValue(true);
  for (const [channel, args] of [["list", []], ["save", [draft(), "secret"]], ["delete", ["ada"]]] as const) {
    expect(await f.invoke(channel, ...args)).toEqual({ ok: false, code: "invalid" });
  }
  for (const method of Object.values(f.store)) expect(method).not.toHaveBeenCalled();
});

it.each([
  null, {}, { ...draft(), identity: { name: " " } },
  { ...draft(), skills: ["unknown"] }, { ...draft(), skills: new Array(3) }, { ...draft(), skills: ["debug", "debug"] },
  { ...draft(), backend: { id: "claude", model: "missing" } },
  { ...draft(), backend: { ...draft().backend, apiKey: "must-not-be-written" } },
  { ...draft(), tools: { ...draft().tools, files: { enabled: true, directory: " " } } },
  { ...draft(), memory: { categories: {}, seed: "" } },
  { ...draft(), harness: { ...draft().harness, does: 42 } },
  { ...draft(), id: "../outside", createdAt: "2026-01-01", hasApiKey: false },
  { ...draft(), id: "ada", createdAt: "bad-date", hasApiKey: false },
])("rejects an invalid save payload: %j", async (value) => {
  const f = fixture();
  expect(await f.invoke("save", value)).toEqual({ ok: false, code: "invalid" });
  expect(f.store.save).not.toHaveBeenCalled();
});

it.each(["..", "../agent", "a/b", "/tmp/agent", "C:\\agent", null, 5])("rejects an unsafe delete id: %s", async (id) => {
  const f = fixture();
  expect(await f.invoke("delete", id)).toEqual({ ok: false, code: "invalid" });
  expect(f.store.delete).not.toHaveBeenCalled();
});

it("rejects extra arguments and malformed API keys", async () => {
  const f = fixture();
  for (const args of [[draft(), { key: "secret" }], [draft(), "key\n"], [draft(), undefined, "extra"]]) {
    expect(await f.invoke("save", ...args)).toEqual({ ok: false, code: "invalid" });
  }
  expect(await f.invoke("list", "extra")).toEqual({ ok: false, code: "invalid" });
  expect(await f.invoke("delete", "ada", "extra")).toEqual({ ok: false, code: "invalid" });
});

it.each(["storage", "keychain", "invalid", "unexpected"])("returns only the safe %s error code", async (code) => {
  const f = fixture();
  const error = code === "unexpected" ? new Error("/private/path secret tool output") : new AgentStoreError(code as "storage" | "keychain" | "invalid");
  f.store.save.mockRejectedValue(error);
  const result = await f.invoke("save", draft(), "secret");
  expect(result).toEqual({ ok: false, code: code === "unexpected" ? "storage" : code });
  expect(JSON.stringify(result)).not.toMatch(/path|secret|stack|message/);
});
