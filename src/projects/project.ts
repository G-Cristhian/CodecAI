import { S } from "../strings.js";

type FieldKind = "text" | "multiline" | "date" | "select";
function field(key: keyof typeof S.projects.fields, kind: FieldKind = "text", maxLength = 2_000) {
  return { key, label: S.projects.fields[key], kind, maxLength };
}

export const PROJECT_FIELDS = {
  name: field("name", "text", 200),
  description: field("description", "multiline", 20_000),
  framework: field("framework"), repoUrl: field("repoUrl"), localPath: field("localPath"),
  course: field("course"), institution: field("institution"), dueDate: field("dueDate", "date", 10),
  brief: field("brief", "multiline", 20_000), canvasUrl: field("canvasUrl"),
  question: field("question", "multiline", 20_000), sources: field("sources", "multiline", 20_000),
  writingType: field("writingType", "select"), audience: field("audience"),
  additionalContext: field("additionalContext", "multiline", 20_000),
} as const;

export const PROJECT_TYPES = {
  code: ["name", "description", "framework", "repoUrl", "localPath"],
  academic: ["name", "course", "institution", "dueDate", "brief", "canvasUrl"],
  research: ["name", "question", "description", "sources"],
  writing: ["name", "writingType", "audience", "description"],
  other: ["name", "description"],
} as const satisfies Record<string, readonly (keyof typeof PROJECT_FIELDS)[]>;

export type ProjectType = keyof typeof PROJECT_TYPES;
export type ProjectFieldKey = keyof typeof PROJECT_FIELDS;
export type ProjectInput = { type: ProjectType; name: string } & Partial<Record<ProjectFieldKey, string>>;
export type Project = ProjectInput & { createdAt: string; additionalContext: string };
export type SavedProject = Project & { id: string };

export const PROJECT_TYPE_IDS = Object.keys(PROJECT_TYPES) as ProjectType[];
export const WRITING_TYPES = Object.keys(S.projects.writingTypes) as (keyof typeof S.projects.writingTypes)[];

export function isProjectType(value: unknown): value is ProjectType {
  return typeof value === "string" && Object.hasOwn(PROJECT_TYPES, value);
}

export function projectFields(type: ProjectType) {
  return [...PROJECT_TYPES[type], "additionalContext" as const].map((key) => PROJECT_FIELDS[key]);
}

export function compareProjects(a: SavedProject, b: SavedProject): number {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.name.localeCompare(b.name);
}
