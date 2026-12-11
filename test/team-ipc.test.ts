import { expect, it, vi } from "vitest";
import { StorageError } from "../src/storage-result.js";
import { ipcFixture, savedAgent } from "./agent-fixtures.js";

const input = { name: "Builders", type: "code", members: [{ agentSlug: "ada", roleLabel: "Lead Dev" }] } as const;
function fixture() {
  const team = { ...input, members: [...input.members], description: "", id: "builders", createdAt: "2026-01-01T00:00:00.000Z" };
  const store = { list: vi.fn(async () => [team]), create: vi.fn(async () => team) };
  const agents = { list: vi.fn(async () => []), save: vi.fn(async () => savedAgent()), delete: vi.fn(async () => {}) };
  return { ...ipcFixture(agents, undefined, store), team, store };
}

it("passes team list and create calls from the trusted main frame", async () => {
  const f = fixture();
  expect(await f.invoke("teams:list")).toEqual({ ok: true, value: [f.team] });
  expect(await f.invoke("teams:create", input)).toEqual({ ok: true, value: f.team });
  expect(f.store.create).toHaveBeenCalledExactlyOnceWith(input);
});

it.each(["unknown", "subframe", "missing", "destroyed"])("rejects team calls from a %s sender", async (kind) => {
  const f = fixture();
  if (kind === "unknown") Object.assign(f.event, { sender: {} });
  if (kind === "subframe") Object.assign(f.event, { senderFrame: { ...f.frame } });
  if (kind === "missing") Object.assign(f.event, { senderFrame: null });
  if (kind === "destroyed") f.contents.isDestroyed.mockReturnValue(true);
  expect(await f.invoke("teams:list")).toEqual({ ok: false, code: "invalid" });
  expect(await f.invoke("teams:create", input)).toEqual({ ok: false, code: "invalid" });
  expect(f.store.list).not.toHaveBeenCalled();
  expect(f.store.create).not.toHaveBeenCalled();
});

it("rejects wrong argument counts before calling the team store", async () => {
  const f = fixture();
  for (const [channel, args] of [["list", ["extra"]], ["create", []], ["create", [input, "extra"]]] as const) {
    expect(await f.invoke(`teams:${channel}`, ...args)).toEqual({ ok: false, code: "invalid" });
  }
  expect(f.store.list).not.toHaveBeenCalled();
  expect(f.store.create).not.toHaveBeenCalled();
});

it.each(["storage", "invalid", "unexpected"])("returns safe team errors for %s failures", async (code) => {
  const f = fixture();
  const error = code === "unexpected" ? new Error("Private file path") : new StorageError(code as "storage" | "invalid");
  f.store.create.mockRejectedValue(error);
  f.store.list.mockRejectedValue(error);
  const expected = { ok: false, code: code === "unexpected" ? "storage" : code };
  expect(await f.invoke("teams:create", input)).toEqual(expected);
  expect(await f.invoke("teams:list")).toEqual(expected);
});
