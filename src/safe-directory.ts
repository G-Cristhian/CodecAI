import fs from "node:fs/promises";
import type { Stats } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { StorageError } from "./storage-result.js";
import { validSlugId } from "./text-validation.js";

export const TEMP_PREFIX = ".tmp-";
export const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
export const missing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "ENOENT";

export class SafeDirectory {
  protected readonly root: string;
  private writes: Promise<unknown> = Promise.resolve();

  constructor(root: string) {
    this.root = resolve(root);
  }

  protected queued<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writes.then(operation);
    this.writes = result.catch(() => {});
    return result;
  }

  protected async ensureDirectory(path: string): Promise<void> {
    const info = await this.stat(path);
    if (info && !info.isDirectory()) throw new StorageError("storage");
    if (!info) await fs.mkdir(path, { recursive: true });
  }

  protected async createUniqueFolder(directory: string, slug: string, files: Record<string, string>, folders: string[] = []): Promise<string> {
    if (!(await this.stat(directory))?.isDirectory()) throw new StorageError("storage");
    const taken = new Set(await fs.readdir(directory));
    let id = slug;
    for (let suffix = 2; taken.has(id); suffix++) id = `${slug}-${suffix}`;
    const temporary = await fs.mkdtemp(join(directory, TEMP_PREFIX));
    let renamed = false;
    const writes: Promise<void>[] = [];
    try {
      for (const [file, content] of Object.entries(files)) {
        writes.push(fs.writeFile(join(temporary, file), content, { encoding: "utf8", flag: "wx", mode: 0o600 }));
      }
      await Promise.all(writes);
      for (const folder of folders) await fs.mkdir(join(temporary, folder));
      const destination = join(directory, id);
      const occupied = await fs.lstat(destination).catch((error: unknown) => {
        if (!missing(error)) throw error;
        return undefined;
      });
      if (occupied) throw new StorageError("storage");
      await fs.rename(temporary, destination);
      renamed = true;
      return id;
    } finally {
      if (!renamed) {
        // Let concurrent writes finish before cleanup, preserving the original error.
        await Promise.allSettled(writes);
        await this.remove(temporary).catch(() => {});
      }
    }
  }

  protected async listJsonFolders<T>(directory: string, fileName: string, parse: (raw: unknown) => T): Promise<(T & { id: string })[]> {
    const info = await this.stat(directory);
    if (!info) return [];
    if (!info.isDirectory()) throw new StorageError("storage");
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const items = await Promise.all(entries
      .filter((entry) => entry.isDirectory() && validSlugId(entry.name))
      .map(async (entry): Promise<(T & { id: string }) | null> => {
        try {
          const path = join(directory, entry.name, fileName);
          if (!(await this.stat(path))?.isFile()) return null;
          const raw: unknown = JSON.parse(await fs.readFile(path, "utf8"));
          return { ...parse(raw), id: entry.name };
        } catch { return null; }
      }));
    return items.filter((item) => item !== null);
  }

  /** Check every component inside userData before accessing a path. Never follow links. */
  protected async stat(path: string): Promise<Stats | undefined> {
    if (path !== this.root) {
      const parent = await this.stat(dirname(path));
      if (!parent) return undefined;
      if (!parent.isDirectory()) throw new StorageError("storage");
    }
    try {
      const info = await fs.lstat(path);
      if (info.isSymbolicLink()) throw new StorageError("storage");
      return info;
    } catch (error) { if (missing(error)) return undefined; throw error; }
  }

  protected async remove(path: string): Promise<void> {
    if (await this.stat(path)) await fs.rm(path, { recursive: true, force: true });
  }

  protected async sweepTemp(directory: string): Promise<void> {
    await Promise.all((await fs.readdir(directory, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && entry.name.startsWith(TEMP_PREFIX))
      .map((entry) => this.remove(join(directory, entry.name))));
  }
}
