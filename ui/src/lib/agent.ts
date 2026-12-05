import { S } from "../../../src/strings";
import { BACKENDS, type AgentColor, type BackendId, type HarnessBlock, type MemoryCategory, type SkillId } from "./agent-data";

export type Harness = Record<HarnessBlock, string>;

export interface Agent {
  id: string;
  identity: { name: string; role: string; color: AgentColor };
  backend: { id: BackendId; model: string };
  harness: Harness;
  skills: SkillId[];
  memory: { categories: Record<MemoryCategory, boolean>; seed: string };
  tools: {
    github: { enabled: boolean; permission: "read" | "write" };
    canvas: { enabled: boolean; permission: "read" };
    files: { enabled: boolean; directory: string };
    web: { enabled: boolean };
    terminal: { enabled: boolean; permission: "allowed" | "full" | "none"; allowedCommands: string };
  };
  createdAt: string;
}

export type AgentDraft = Omit<Agent, "id" | "createdAt">;

export function createAgentDraft(): AgentDraft {
  return {
    identity: { name: "", role: "", color: "blue" },
    backend: { id: "claude", model: BACKENDS.claude.models[0].id },
    harness: { ...S.harness.templateText.blank },
    skills: [],
    memory: { categories: { decisions: false, corrections: false, preferences: false, domain: false, history: false }, seed: "" },
    tools: {
      github: { enabled: false, permission: "read" },
      canvas: { enabled: false, permission: "read" },
      files: { enabled: false, directory: "" },
      web: { enabled: false },
      terminal: { enabled: false, permission: "none", allowedCommands: "" },
    },
  };
}
