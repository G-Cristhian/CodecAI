import type { SavedAgent, AgentInput } from "./agent.js";
import type { ProjectBridge } from "../projects/bridge.js";
import type { StorageResult as AgentResult } from "../storage-result.js";

export { StorageError as AgentStorageError } from "../storage-result.js";
export type { StorageErrorCode as AgentErrorCode, StorageResult as AgentResult } from "../storage-result.js";

export interface AgentBridge {
  list(): Promise<AgentResult<SavedAgent[]>>;
  save(agent: AgentInput, apiKey?: string): Promise<AgentResult<SavedAgent>>;
  delete(id: string): Promise<AgentResult<void>>;
}

export interface LoomBridge { agents: AgentBridge; projects: ProjectBridge }
