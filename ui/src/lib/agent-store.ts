import { S } from "../../../src/strings";
import { AGENT_COLORS, BACKENDS, SKILLS, type BackendId } from "./agent-data";
import { createAgentDraft, type Agent } from "./agent";
import { AGENT_STORE_KEY } from "./storage-keys";

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function choice<T extends string>(value: unknown, values: readonly T[], fallback: T): T {
  return values.includes(value as T) ? value as T : fallback;
}
function fields<T extends Record<string, string | boolean>>(value: unknown, defaults: T): T {
  const saved = record(value);
  const result = { ...defaults };
  for (const key in defaults) {
    if (typeof saved[key] === typeof defaults[key]) result[key] = saved[key] as T[typeof key];
  }
  return result;
}

function recoverAgent(value: unknown): Agent | null {
  const saved = record(value);
  const identity = record(saved.identity);
  if (typeof saved.id !== "string" || !saved.id.trim() || typeof identity.name !== "string" || !identity.name.trim()) return null;
  const draft = createAgentDraft();
  const backend = record(saved.backend);
  const backendId = choice(backend.id, Object.keys(BACKENDS) as BackendId[], draft.backend.id);
  const models = BACKENDS[backendId].models;
  const memory = record(saved.memory);
  const tools = record(saved.tools);
  const github = record(tools.github);
  const terminal = record(tools.terminal);
  return {
    ...draft,
    id: saved.id,
    createdAt: typeof saved.createdAt === "string" && Number.isFinite(Date.parse(saved.createdAt)) ? saved.createdAt : new Date(0).toISOString(),
    identity: { ...fields(identity, draft.identity), color: choice(identity.color, AGENT_COLORS, draft.identity.color) },
    backend: { id: backendId, model: models.find((model) => model.id === backend.model)?.id ?? models[0].id },
    harness: fields(saved.harness, draft.harness),
    skills: Array.isArray(saved.skills) ? [...new Set(saved.skills.filter((id): id is Agent["skills"][number] => SKILLS.includes(id)))] : draft.skills,
    memory: { categories: fields(memory.categories, draft.memory.categories), seed: fields(memory, { seed: draft.memory.seed }).seed },
    tools: {
      github: { ...fields(github, draft.tools.github), permission: choice(github.permission, ["read", "write"], draft.tools.github.permission) },
      canvas: fields(tools.canvas, draft.tools.canvas),
      files: fields(tools.files, draft.tools.files),
      web: fields(tools.web, draft.tools.web),
      terminal: {
        ...fields(terminal, draft.tools.terminal),
        // Previously disabled terminals remain off when reading the old shape.
        permission: terminal.enabled === false ? "none" : choice(terminal.permission, ["none", "allowed", "full"], draft.tools.terminal.permission),
      },
    },
  };
}

function readAgents(): Agent[] {
  // A failed read must stop a save, since the existing library is unknown.
  const raw = localStorage.getItem(AGENT_STORE_KEY);
  let value: unknown;
  try { value = JSON.parse(raw ?? "[]"); } catch { return []; }
  return Array.isArray(value) ? value.map(recoverAgent).filter((agent) => agent !== null) : [];
}

export function listAgents(): Agent[] {
  try { return readAgents(); } catch { return []; }
}

export class StorageWriteError extends Error {
  constructor(cause: unknown) {
    super(S.builder.saveError, { cause });
    this.name = "StorageWriteError";
  }
}

export function saveAgent(agent: Agent): Agent[] {
  if (!recoverAgent(agent)) throw new Error(S.common.error);
  const agents = readAgents();
  const index = agents.findIndex((saved) => saved.id === agent.id);
  if (index < 0) agents.push(agent);
  else agents[index] = agent;
  const serialized = JSON.stringify(agents);
  try { localStorage.setItem(AGENT_STORE_KEY, serialized); } catch (error) { throw new StorageWriteError(error); }
  return agents;
}
