import { vi } from "vitest";
import { createAgentDraft, type AgentDraft } from "../src/agents/agent.js";
import type { Keychain } from "../src/keychain.js";

export function draft(name = "Ada"): AgentDraft {
  const value = createAgentDraft();
  value.identity = { name, role: "Code helper", color: "blue" };
  return value;
}

export function fakeKeychain() {
  const secrets = new Map<string, string>();
  return {
    available: vi.fn(() => true),
    get: vi.fn((id: string) => secrets.get(id)),
    set: vi.fn((id: string, secret: string) => { secrets.set(id, secret); }),
    delete: vi.fn((id: string) => { secrets.delete(id); }),
  } satisfies Keychain;
}
