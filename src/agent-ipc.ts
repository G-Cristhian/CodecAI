import type { IpcMain, WebContents } from "electron";
import type { AgentFileStore } from "./agent-files.js";
import { storageHandler } from "./storage-ipc.js";

export function registerAgentHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  contents: WebContents,
  store: Pick<AgentFileStore, "list" | "save" | "delete">,
): void {
  const handle = storageHandler(ipcMain, contents);
  handle("agents:list", 0, () => store.list());
  handle("agents:save", [1, 2], (agent, apiKey) => store.save(agent, apiKey));
  handle("agents:delete", 1, (id) => store.delete(id));
}
