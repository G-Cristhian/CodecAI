import { S } from "../../../src/strings";
import { AGENT_COLORS, BACKENDS, HARNESS_BLOCKS, MEMORY_CATEGORIES, SKILLS, type BackendId } from "./agent-data";
import type { Agent } from "./agent";

export const AGENT_STORE_KEY = "codecai.agents";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const string = (value: unknown): value is string => typeof value === "string";
const oneOf = (value: unknown, values: readonly string[]) => string(value) && values.includes(value);

function isAgent(value: unknown): value is Agent {
  if (!record(value)) return false;
  const { id, identity, backend, harness, skills, memory, tools, createdAt } = value;
  if (!string(id) || !id.trim() || !string(createdAt) || !Number.isFinite(Date.parse(createdAt))) return false;
  if (!record(identity) || !string(identity.name) || !identity.name.trim() || !string(identity.role) || !oneOf(identity.color, AGENT_COLORS)) return false;
  if (!record(backend) || !oneOf(backend.id, Object.keys(BACKENDS))) return false;
  if (!BACKENDS[backend.id as BackendId].models.some((model) => model.id === backend.model)) return false;
  if (!record(harness) || !HARNESS_BLOCKS.every((key) => string(harness[key]))) return false;
  if (!Array.isArray(skills) || !skills.every((id) => oneOf(id, SKILLS)) || new Set(skills).size !== skills.length) return false;
  if (!record(memory) || !record(memory.categories) || !string(memory.seed)) return false;
  const categories = memory.categories;
  if (!MEMORY_CATEGORIES.every((key) => typeof categories[key] === "boolean")) return false;
  if (!record(tools)) return false;
  const { github, canvas, files, web, terminal } = tools;
  if (![github, canvas, files, web, terminal].every((tool) => record(tool) && typeof tool.enabled === "boolean")) return false;
  return record(github) && oneOf(github.permission, ["read", "write"])
    && record(canvas) && canvas.permission === "read"
    && record(files) && string(files.directory)
    && record(terminal) && oneOf(terminal.permission, ["allowed", "full", "none"]) && string(terminal.allowedCommands);
}

export function listAgents(): Agent[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(AGENT_STORE_KEY) ?? "[]");
    if (!Array.isArray(value) || !value.every(isAgent)) return [];
    if (new Set(value.map((agent) => agent.id)).size !== value.length) return [];
    return value;
  } catch {
    return [];
  }
}

export function saveAgent(agent: Agent): Agent[] {
  if (!isAgent(agent)) throw new Error(S.builder.saveError);
  const agents = listAgents();
  const index = agents.findIndex((saved) => saved.id === agent.id);
  if (index < 0) agents.push(agent);
  else agents[index] = agent;
  // Let callers keep the draft open and show an error if storage cannot accept the write.
  localStorage.setItem(AGENT_STORE_KEY, JSON.stringify(agents));
  return agents;
}
