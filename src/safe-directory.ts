import fs from "node:fs/promises";
import type { Stats } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { StorageError } from "./storage-result.js";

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
