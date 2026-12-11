import type { Agent, AgentInput } from "./agent.js";

export type AgentErrorCode = "storage" | "keychain" | "invalid";
export class AgentStorageError extends Error {
  constructor(public readonly code: AgentErrorCode) {
    super(code);
    this.name = "AgentStorageError";
  }
}

export type AgentResult<T> = { ok: true; value: T } | { ok: false; code: AgentErrorCode };

export interface AgentBridge {
  list(): Promise<AgentResult<Agent[]>>;
  save(agent: AgentInput, apiKey?: string): Promise<AgentResult<Agent>>;
  delete(id: string): Promise<AgentResult<void>>;
}

export interface CodecaiBridge { agents: AgentBridge }
