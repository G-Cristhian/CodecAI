import { StorageError } from "./storage-result.js";

export const hasControlCharacters = (value: string): boolean => /[\u0000-\u001f\u007f-\u009f]/u.test(value);

export function validSlugId(value: string): boolean {
  return !/[^a-z0-9-]|--|^-|-$/.test(value) && value.length > 0
    && value.replace(/-(?:[2-9]|[1-9][0-9]+)$/, "").length <= 64;
}

export function normalizeCreatedAt(value: unknown): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))
    || new Date(value).toISOString() !== value) throw new StorageError("invalid");
  return value;
}

export function nameSlug(name: string, fallback: string): string {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-").replace(/^-/, "").slice(0, 64).replace(/-$/, "") || fallback;
}
