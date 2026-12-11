import { S } from "../strings.js";
import { BACKENDS, type AgentColor, type BackendId, type HarnessBlock, type MemoryCategory, type SkillId } from "./agent-data.js";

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
    canvas: { enabled: boolean };
    files: { enabled: boolean; directory: string };
    web: { enabled: boolean };
    terminal: { permission: "allowed" | "full" | "none"; allowedCommands: string };
  };
  createdAt: string;
  hasApiKey: boolean;
}

export type AgentDraft = Omit<Agent, "id" | "createdAt" | "hasApiKey">;

export type AgentInput = AgentDraft | Agent;

/** File metadata for display only; never part of an agent's saved configuration. */
export interface SavedAgent extends Agent {
  readonly updatedAt: string;
  readonly folder: string;
}

export function agentDraft(agent: AgentDraft): AgentDraft {
  const { identity, backend, harness, skills, memory, tools } = agent;
  return { identity, backend, harness, skills, memory, tools };
}

export function withoutAgentMetadata(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const { updatedAt, folder, ...input } = value as Record<string, unknown>;
  return input;
}

export function createAgentDraft(): AgentDraft {
  return {
    identity: { name: "", role: "", color: "blue" },
    backend: { id: "claude", model: BACKENDS.claude.models[0].id },
    harness: { ...S.harness.templateText.blank },
    skills: [],
    memory: { categories: { decisions: false, corrections: false, preferences: false, domain: false, history: false }, seed: "" },
    tools: {
      github: { enabled: false, permission: "read" },
      canvas: { enabled: false },
      files: { enabled: false, directory: "" },
      web: { enabled: false },
      terminal: { permission: "none", allowedCommands: "" },
    },
  };
}
