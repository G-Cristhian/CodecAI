import { join } from "node:path";
import { SafeDirectory, json } from "./safe-directory.js";
import { nameSlug } from "./text-validation.js";
import { compareProjects, type Project, type SavedProject } from "./projects/project.js";
import { normalizeProject, normalizeSavedProject } from "./projects/project-validation.js";
import { projectContext } from "./projects/context.js";

export class ProjectFileStore extends SafeDirectory {
  private readonly directory: string;

  constructor(root: string) {
    super(root);
    this.directory = join(this.root, "projects");
  }

  async initialize(): Promise<void> {
    await this.ensureDirectory(this.root);
    await this.ensureDirectory(this.directory);
    await this.sweepTemp(this.directory);
  }

  list(): Promise<SavedProject[]> {
    return this.queued(async () => (await this.listJsonFolders(this.directory, "project.json", normalizeSavedProject)).sort(compareProjects));
  }

  async create(input: unknown): Promise<SavedProject> {
    const { type, name, ...rest } = normalizeProject(input);
    return this.queued(async () => {
      const project: Project = { type, name, createdAt: new Date().toISOString(), ...rest };
      const id = await this.createUniqueFolder(this.directory, nameSlug(name, "project"), {
        "project.json": json(project),
        "context.md": projectContext(project),
        "agents.json": json([]),
      }, ["sessions"]);
      return { ...project, id };
    });
  }
}
