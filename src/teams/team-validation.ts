import { validAgentId } from "../agents/agent-validation.js";
import { isProjectType } from "../projects/project.js";
import { StorageError } from "../storage-result.js";
import { hasControlCharacters, normalizeCreatedAt } from "../text-validation.js";
import { MAX_TEAM_MEMBERS, type Team } from "./team.js";

function object(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new StorageError("invalid");
  return input as Record<string, unknown>;
}

function text(raw: unknown, maxLength: number, multiline = false): string {
  if (typeof raw !== "string" || hasControlCharacters(multiline ? raw.replace(/[\n\t]/g, "") : raw)) {
    throw new StorageError("invalid");
  }
  const value = raw.trim();
  if (value.length > maxLength || (!multiline && !value)) throw new StorageError("invalid");
  return value;
}

export function normalizeTeam(input: unknown): Omit<Team, "createdAt"> {
  const value = object(input);
  if (Object.keys(value).some((key) => !["name", "type", "description", "members"].includes(key))
    || !isProjectType(value.type) || !Array.isArray(value.members) || value.members.length > MAX_TEAM_MEMBERS) {
    throw new StorageError("invalid");
  }
  const seen = new Set<string>();
  const members = Array.from(value.members, (raw) => {
    const member = object(raw);
    if (Object.keys(member).some((key) => !["agentSlug", "roleLabel"].includes(key))
      || !validAgentId(member.agentSlug) || seen.has(member.agentSlug)) throw new StorageError("invalid");
    seen.add(member.agentSlug);
    return { agentSlug: member.agentSlug, roleLabel: text(member.roleLabel, 100) };
  });
  return {
    name: text(value.name, 200), type: value.type,
    description: text(value.description === undefined ? "" : value.description, 20_000, true), members,
  };
}

export function normalizeSavedTeam(raw: unknown): Team {
  const { createdAt, ...input } = object(raw);
  return { ...normalizeTeam(input), createdAt: normalizeCreatedAt(createdAt) };
}
