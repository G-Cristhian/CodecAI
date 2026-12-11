import type { ProjectInput, SavedProject } from "../../../src/projects/project.js";
import { request } from "./bridge-request";

export function listProjects(): Promise<SavedProject[]> {
  return request(() => window.loom.projects.list());
}

export function createProject(input: ProjectInput): Promise<SavedProject> {
  return request(() => window.loom.projects.create(input));
}
