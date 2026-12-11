import type { SavedAgent, AgentInput } from "../../../src/agents/agent.js";
import { request } from "./bridge-request";

export function listAgents(): Promise<SavedAgent[]> {
  return request(() => window.loom.agents.list());
}

export function saveAgent(agent: AgentInput, apiKey?: string): Promise<SavedAgent> {
  return request(() => window.loom.agents.save(agent, apiKey));
}

export function deleteAgent(id: string): Promise<void> {
  return request(() => window.loom.agents.delete(id));
}
