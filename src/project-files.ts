import fs from "node:fs/promises";
import type { Stats } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { StorageError } from "./storage-result.js";
import { nameSlug } from "./text-validation.js";
import { compareProjects, projectFields, type Project, type SavedProject } from "./projects/project.js";
import { normalizeProject } from "./projects/project-validation.js";
import { projectContext } from "./projects/context.js";

const TEMP_PREFIX = ".tmp-";

export class ProjectFileStore {
  private readonly root: string;
  private readonly directory: string;
  private writes: Promise<unknown> = Promise.resolve();

  constructor(root: string) {
    this.root = resolve(root);
    this.directory = join(this.root, "projects");
  }

  private queued<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writes.then(operation);
    this.writes = result.catch(() => {});
    return result;
  }

  /** Like agent storage, check every component inside userData without following links. */
  private async stat(path: string): Promise<Stats | undefined> {
    if (path !== this.root) {
      const parent = await this.stat(dirname(path));
      if (!parent) return undefined;
      if (!parent.isDirectory()) throw new StorageError("storage");
    }
    try {
      const info = await fs.lstat(path);
      if (info.isSymbolicLink()) throw new StorageError("storage");
      return info;
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return undefined;
      throw error;
    }
  }

  async initialize(): Promise<void> {
    for (const path of [this.root, this.directory]) {
      const info = await this.stat(path);
      if (info && !info.isDirectory()) throw new StorageError("storage");
      if (!info) await fs.mkdir(path, { recursive: true });
    }
    for (const entry of await fs.readdir(this.directory, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith(TEMP_PREFIX)) {
        const path = join(this.directory, entry.name);
        await this.stat(path);
        await fs.rm(path, { recursive: true, force: true });
      }
    }
  }

  list(): Promise<SavedProject[]> {
    return this.queued(async () => {
      const info = await this.stat(this.directory);
      if (!info) return [];
      if (!info.isDirectory()) throw new StorageError("storage");
      const entries = await fs.readdir(this.directory, { withFileTypes: true });
      const projects = await Promise.all(entries
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith(TEMP_PREFIX))
        .map(async (entry): Promise<SavedProject | null> => {
          try {
            const path = join(this.directory, entry.name, "project.json");
            if (!(await this.stat(path))?.isFile()) return null;
            const raw: unknown = JSON.parse(await fs.readFile(path, "utf8"));
            const normalized = normalizeProject(raw);
            const { createdAt } = raw as Record<string, unknown>;
            if (typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))
              || new Date(createdAt).toISOString() !== createdAt) return null;
            return { ...normalized, createdAt, id: entry.name };
          } catch { return null; }
        }));
      return projects.filter((project): project is SavedProject => project !== null).sort(compareProjects);
    });
  }

  async create(input: unknown): Promise<SavedProject> {
    const normalized = normalizeProject(input);
    return this.queued(async () => {
      if (!(await this.stat(this.directory))?.isDirectory()) throw new StorageError("storage");
      const slug = nameSlug(normalized.name, "project");
      let id = slug;
      for (let suffix = 2; await this.stat(join(this.directory, id)); suffix++) id = `${slug}-${suffix}`;
      const project: Project = {
        type: normalized.type, name: normalized.name, createdAt: new Date().toISOString(),
        ...Object.fromEntries(projectFields(normalized.type)
          .filter((field) => field.key !== "name" && field.key !== "additionalContext")
          .map((field) => [field.key, normalized[field.key]])),
        additionalContext: normalized.additionalContext,
      };
      const temporary = await fs.mkdtemp(join(this.directory, TEMP_PREFIX));
      try {
        const files = {
          "project.json": JSON.stringify(project, null, 2) + "\n",
          "context.md": projectContext(project),
          "agents.json": "[]\n",
        };
        for (const [name, content] of Object.entries(files)) {
          await fs.writeFile(join(temporary, name), content, { encoding: "utf8", flag: "wx", mode: 0o600 });
        }
        await fs.mkdir(join(temporary, "sessions"));
        await this.stat(temporary);
        if (await this.stat(join(this.directory, id))) throw new StorageError("storage");
        await fs.rename(temporary, join(this.directory, id));
      } finally {
        if (await this.stat(temporary)) await fs.rm(temporary, { recursive: true, force: true });
      }
      return { ...project, id };
    });
  }
}
