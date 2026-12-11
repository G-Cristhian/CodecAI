import fs from "node:fs/promises";
import { join } from "node:path";
import { StorageError } from "./storage-result.js";
import { SafeDirectory, TEMP_PREFIX, json, missing } from "./safe-directory.js";
import { nameSlug } from "./text-validation.js";
import { compareProjects, type Project, type SavedProject } from "./projects/project.js";
import { normalizeProject, normalizeSavedProject, validProjectId } from "./projects/project-validation.js";
import { projectContext } from "./projects/context.js";

export class ProjectFileStore extends SafeDirectory {
  private readonly directory: string;

  constructor(root: string) {
    super(root);
    this.directory = join(this.root, "projects");
  }

  async initialize(): Promise<void> {
    for (const path of [this.root, this.directory]) {
      const info = await this.stat(path);
      if (info && !info.isDirectory()) throw new StorageError("storage");
      if (!info) await fs.mkdir(path, { recursive: true });
    }
    await this.sweepTemp(this.directory);
  }

  list(): Promise<SavedProject[]> {
    return this.queued(async () => {
      const info = await this.stat(this.directory);
      if (!info) return [];
      if (!info.isDirectory()) throw new StorageError("storage");
      const entries = await fs.readdir(this.directory, { withFileTypes: true });
      const projects = await Promise.all(entries
        .filter((entry) => entry.isDirectory() && validProjectId(entry.name))
        .map(async (entry): Promise<SavedProject | null> => {
          try {
            const path = join(this.directory, entry.name, "project.json");
            if (!(await fs.lstat(path)).isFile()) return null;
            const raw: unknown = JSON.parse(await fs.readFile(path, "utf8"));
            return { ...normalizeSavedProject(raw), id: entry.name };
          } catch { return null; }
        }));
      return projects.filter((project): project is SavedProject => project !== null).sort(compareProjects);
    });
  }

  async create(input: unknown): Promise<SavedProject> {
    const { type, name, ...rest } = normalizeProject(input);
    return this.queued(async () => {
      if (!(await this.stat(this.directory))?.isDirectory()) throw new StorageError("storage");
      const slug = nameSlug(name, "project");
      const taken = new Set(await fs.readdir(this.directory));
      let id = slug;
      for (let suffix = 2; taken.has(id); suffix++) id = `${slug}-${suffix}`;
      const project: Project = { type, name, createdAt: new Date().toISOString(), ...rest };
      const temporary = await fs.mkdtemp(join(this.directory, TEMP_PREFIX));
      let renamed = false;
      const writes: Promise<void>[] = [];
      try {
        const files = {
          "project.json": json(project),
          "context.md": projectContext(project),
          "agents.json": json([]),
        };
        for (const [file, content] of Object.entries(files)) {
          writes.push(fs.writeFile(join(temporary, file), content, { encoding: "utf8", flag: "wx", mode: 0o600 }));
        }
        await Promise.all(writes);
        await fs.mkdir(join(temporary, "sessions"));
        const destination = join(this.directory, id);
        const occupied = await fs.lstat(destination).catch((error: unknown) => {
          if (!missing(error)) throw error;
          return undefined;
        });
        if (occupied) throw new StorageError("storage");
        await fs.rename(temporary, destination);
        renamed = true;
      } finally {
        if (!renamed) {
          // Let concurrent writes finish before cleanup, preserving the original error.
          await Promise.allSettled(writes);
          await this.remove(temporary).catch(() => {});
        }
      }
      return { ...project, id };
    });
  }
}
