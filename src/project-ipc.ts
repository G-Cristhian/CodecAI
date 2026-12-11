import type { IpcMain, WebContents } from "electron";
import type { ProjectFileStore } from "./project-files.js";
import { storageHandler } from "./storage-ipc.js";
import { StorageError } from "./storage-result.js";

export function registerProjectHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  contents: WebContents,
  store: Pick<ProjectFileStore, "list" | "create">,
): void {
  const handle = storageHandler(ipcMain, contents);
  handle("projects:list", async (...args) => {
    if (args.length) throw new StorageError("invalid");
    return store.list();
  });
  handle("projects:create", async (...args) => {
    if (args.length !== 1) throw new StorageError("invalid");
    return store.create(args[0]);
  });
}
