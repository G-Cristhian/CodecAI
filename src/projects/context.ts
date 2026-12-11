import { S } from "../strings.js";
import { projectFields, type ProjectInput } from "./project.js";

export function projectContext(project: ProjectInput): string {
  const blocks = [`# ${project.name}`, S.projects.summaries[project.type]];
  for (const field of projectFields(project.type)) {
    const value = project[field.key];
    if (field.required || !value) continue;
    const display = field.options?.[value] ?? value;
    blocks.push(`## ${field.label}\n\n${display}`);
  }
  return blocks.join("\n\n") + "\n";
}
