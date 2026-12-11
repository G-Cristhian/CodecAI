import type { IpcMain, WebContents } from "electron";
import type { AgentFileStore } from "./agent-files.js";
import { AgentStorageError } from "./agents/bridge.js";
import { storageHandler } from "./storage-ipc.js";

export function registerAgentHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  contents: WebContents,
  store: Pick<AgentFileStore, "list" | "save" | "delete">,
): void {
  const handle = storageHandler(ipcMain, contents);
  handle("agents:list", async (...args) => {
    if (args.length) throw new AgentStorageError("invalid");
    return store.list();
  });
  handle("agents:save", async (...args) => {
    const [agent, apiKey] = args;
    if (args.length < 1 || args.length > 2) {
      throw new AgentStorageError("invalid");
    }
    return store.save(agent, apiKey);
  });
  handle("agents:delete", async (...args) => {
    if (args.length !== 1) throw new AgentStorageError("invalid");
    return store.delete(args[0]);
  });
}
