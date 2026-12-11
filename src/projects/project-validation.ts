import { StorageError } from "../storage-result.js";
import { isProjectType, projectFields, WRITING_TYPES, type ProjectInput } from "./project.js";

export function validDueDate(value: string): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Normalize only fields belonging to this type, including empty optional fields. */
export function normalizeProject(input: unknown): ProjectInput & { additionalContext: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new StorageError("invalid");
  const value = input as Record<string, unknown>;
  if (!isProjectType(value.type)) throw new StorageError("invalid");
  const result: ProjectInput & { additionalContext: string } = { type: value.type, name: "", additionalContext: "" };
  for (const field of projectFields(value.type)) {
    const raw = value[field.key] === undefined ? "" : value[field.key];
    if (typeof raw !== "string") throw new StorageError("invalid");
    const text = raw.trim();
    if (text.length > field.maxLength || (field.key === "name" && !text)
      || (field.kind === "date" && !validDueDate(text))
      || (field.key === "writingType" && text !== "" && !WRITING_TYPES.some((type) => type === text))) {
      throw new StorageError("invalid");
    }
    result[field.key] = text;
  }
  return result;
}
