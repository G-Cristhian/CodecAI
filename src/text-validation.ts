export const hasControlCharacters = (value: string): boolean => /[\u0000-\u001f\u007f-\u009f]/u.test(value);

export function nameSlug(name: string, fallback: string): string {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-").replace(/^-/, "").slice(0, 64).replace(/-$/, "") || fallback;
}
