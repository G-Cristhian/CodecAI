import { StorageError } from "../storage-result.js";
import { hasControlCharacters } from "../text-validation.js";
import { isProjectType, projectFields, type NormalizedProject, type Project } from "./project.js";

export function validProjectId(value: string): boolean {
  return !/[^a-z0-9-]|--|^-|-$/.test(value) && value.length > 0
    && value.replace(/-(?:[2-9]|[1-9][0-9]+)$/, "").length <= 64;
}

export function validDueDate(value: string): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Normalize only fields belonging to this type, including empty optional fields. */
export function normalizeProject(input: unknown): NormalizedProject {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new StorageError("invalid");
  const value = input as Record<string, unknown>;
  if (!isProjectType(value.type)) throw new StorageError("invalid");
  const fields = projectFields(value.type).map((field) => {
    const raw = value[field.key] === undefined ? "" : value[field.key];
    if (typeof raw !== "string" || hasControlCharacters(field.kind === "multiline" ? raw.replace(/[\n\t]/g, "") : raw)) {
      throw new StorageError("invalid");
    }
    const text = raw.trim();
    if (text.length > field.maxLength || (field.required && !text)
      || (field.kind === "date" && !validDueDate(text))
      || (field.options && text !== "" && !Object.hasOwn(field.options, text))) {
      throw new StorageError("invalid");
    }
    return [field.key, text];
  });
  return { type: value.type, ...Object.fromEntries(fields) } as NormalizedProject;
}

export function normalizeSavedProject(raw: unknown): Project {
  const { type, name, ...rest } = normalizeProject(raw);
  const { createdAt } = raw as Record<string, unknown>;
  if (typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))
    || new Date(createdAt).toISOString() !== createdAt) throw new StorageError("invalid");
  return { type, name, createdAt, ...rest };
}
