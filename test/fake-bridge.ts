import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, vi } from "vitest";
import { AgentFileStore } from "../src/agent-files.js";
import type { Agent, AgentInput } from "../src/agents/agent.js";
import type { AgentBridge } from "../src/agents/bridge.js";
import { fakeKeychain, ipcFixture } from "./agent-fixtures.js";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

export async function installFakeBridge(initial: Agent[] = []) {
  const root = await fs.mkdtemp(join(tmpdir(), "codecai-renderer-"));
  roots.push(root);
  const store = new AgentFileStore(root, fakeKeychain());
  await store.initialize();
  for (const { id, createdAt, hasApiKey, ...input } of initial) await store.save(input);
  const { invoke } = ipcFixture(store);
  const bridge = {
    list: vi.fn(() => invoke<Agent[]>("agents:list")),
    save: vi.fn((input: AgentInput, apiKey?: string) => invoke<Agent>("agents:save", input, apiKey)),
    delete: vi.fn((id: string) => invoke<void>("agents:delete", id)),
  } satisfies AgentBridge;
  window.codecai = { agents: bridge };
  return bridge;
}
