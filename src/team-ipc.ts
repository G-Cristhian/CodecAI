import type { IpcMain, WebContents } from "electron";
import type { TeamFileStore } from "./team-files.js";
import { storageHandler } from "./storage-ipc.js";

export function registerTeamHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  contents: WebContents,
  store: Pick<TeamFileStore, "list" | "create">,
): void {
  const handle = storageHandler(ipcMain, contents);
  handle("teams:list", 0, () => store.list());
  handle("teams:create", 1, (input) => store.create(input));
}
