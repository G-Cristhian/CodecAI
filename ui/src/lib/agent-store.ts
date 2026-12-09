import { S } from "../../../src/strings.js";
import type { Agent, AgentInput } from "../../../src/agents/agent.js";
import type { AgentErrorCode, AgentResult } from "../../../src/agents/bridge.js";

export class AgentStorageError extends Error {
  constructor(public readonly code: AgentErrorCode) {
    super(S.common.error);
    this.name = "AgentStorageError";
  }
}

async function request<T>(invoke: () => Promise<AgentResult<T>>): Promise<T> {
  let result: AgentResult<T>;
  try { result = await invoke(); }
  catch { throw new Error(S.common.error); }
  if (!result.ok) throw new AgentStorageError(result.code);
  return result.value;
}

export function listAgents(): Promise<Agent[]> {
  return request(() => window.codecai.agents.list());
}

export function saveAgent(agent: AgentInput, apiKey?: string): Promise<Agent> {
  return request(() => window.codecai.agents.save(agent, apiKey));
}

export function deleteAgent(id: string): Promise<void> {
  return request(() => window.codecai.agents.delete(id));
}
