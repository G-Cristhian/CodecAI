import type { IpcMainInvokeEvent, WebContents } from "electron";
import { vi } from "vitest";
import { createAgentDraft, type Agent, type AgentDraft } from "../src/agents/agent.js";
import type { AgentResult } from "../src/agents/bridge.js";
import { registerAgentHandlers } from "../src/agent-ipc.js";
import type { Keychain } from "../src/keychain.js";

export function draft(name = "Ada"): AgentDraft {
  const value = createAgentDraft();
  value.identity = { name, role: "Code helper", color: "blue" };
  return value;
}

export function savedAgent(overrides: Partial<Agent> = {}): Agent {
  return { ...draft(), id: "ada", createdAt: "2026-01-01T00:00:00.000Z", hasApiKey: false, ...overrides };
}

export function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

export function fakeKeychain() {
  const secrets = new Map<string, string>();
  return {
    available: vi.fn(async () => true),
    get: vi.fn(async (id: string) => secrets.get(id)),
    set: vi.fn(async (id: string, secret: string) => { secrets.set(id, secret); }),
    delete: vi.fn(async (id: string) => { secrets.delete(id); }),
  } satisfies Keychain;
}

export function ipcFixture(store: Parameters<typeof registerAgentHandlers>[2]) {
  const page = "file:///test-app/ui/index.html";
  const frame = { url: page + "#/agents/new" };
  const contents = { isDestroyed: vi.fn(() => false), mainFrame: frame };
  const event = { sender: contents, senderFrame: frame } as unknown as IpcMainInvokeEvent;
  const handlers = new Map<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown>();
  const ipcMain = { handle: vi.fn((channel, handler) => { handlers.set(channel, handler); }) };
  registerAgentHandlers(ipcMain, contents as unknown as WebContents, store);
  const invoke = async <T = unknown>(channel: string, ...args: unknown[]): Promise<AgentResult<T>> =>
    handlers.get(channel)!(event, ...args) as Promise<AgentResult<T>>;
  return { page, frame, contents, event, handlers, ipcMain, invoke };
}
