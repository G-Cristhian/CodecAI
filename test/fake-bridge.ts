import { vi } from "vitest";
import type { Agent, AgentInput } from "../src/agents/agent.js";
import type { AgentBridge, AgentResult } from "../src/agents/bridge.js";
import { agentSlug } from "../src/agents/agent-validation.js";

export function installFakeBridge(initial: Agent[] = []) {
  let agents = JSON.parse(JSON.stringify(initial)) as Agent[];
  const bridge = {
    list: vi.fn(async (): Promise<AgentResult<Agent[]>> => ({ ok: true, value: JSON.parse(JSON.stringify(agents)) })),
    save: vi.fn(async (input: AgentInput, apiKey?: string): Promise<AgentResult<Agent>> => {
      let id = "id" in input ? input.id : agentSlug(input.identity.name);
      if (!("id" in input)) {
        const base = id;
        for (let suffix = 2; agents.some((agent) => agent.id === id); suffix++) id = `${base}-${suffix}`;
      }
      const existing = agents.find((agent) => agent.id === id);
      const agent: Agent = {
        ...input, id, createdAt: existing?.createdAt ?? new Date().toISOString(),
        hasApiKey: !!apiKey || (existing?.hasApiKey ?? false),
      };
      agents = [...agents.filter((saved) => saved.id !== id), JSON.parse(JSON.stringify(agent))];
      return { ok: true, value: agent };
    }),
    delete: vi.fn(async (id: string): Promise<AgentResult<void>> => {
      agents = agents.filter((agent) => agent.id !== id);
      return { ok: true, value: undefined };
    }),
  } satisfies AgentBridge;
  window.codecai = { agents: bridge };
  return bridge;
}
