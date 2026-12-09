import type { AgentErrorCode } from "./agents/bridge.js";

export class AgentStoreError extends Error {
  constructor(public readonly code: AgentErrorCode) {
    super(code);
    this.name = "AgentStoreError";
  }
}
