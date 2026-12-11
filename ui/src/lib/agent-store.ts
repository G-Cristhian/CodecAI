import { S } from "../../../src/strings.js";
import { withoutAgentMetadata, type SavedAgent, type AgentInput } from "../../../src/agents/agent.js";
import { AgentStorageError, type AgentResult } from "../../../src/agents/bridge.js";

async function request<T>(invoke: () => Promise<AgentResult<T>>): Promise<T> {
  let result: AgentResult<T>;
  try { result = await invoke(); }
  catch { throw new Error(S.common.error); }
  if (!result.ok) throw new AgentStorageError(result.code);
  return result.value;
}

export function listAgents(): Promise<SavedAgent[]> {
  return request(() => window.codecai.agents.list());
}

export function saveAgent(agent: AgentInput, apiKey?: string): Promise<SavedAgent> {
  return request(() => window.codecai.agents.save(withoutAgentMetadata(agent) as AgentInput, apiKey));
}

export function deleteAgent(id: string): Promise<void> {
  return request(() => window.codecai.agents.delete(id));
}
