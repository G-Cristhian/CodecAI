import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";
import type { AgentFileStore } from "./agent-files.js";
import { AgentStorageError, type AgentResult } from "./agents/bridge.js";

export function registerAgentHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  contents: WebContents,
  store: Pick<AgentFileStore, "list" | "save" | "delete">,
): void {
  const trusted = (event: IpcMainInvokeEvent) => !contents.isDestroyed()
    && event.sender === contents && event.senderFrame === contents.mainFrame;
  const handle = (channel: string, action: (...args: unknown[]) => Promise<unknown>) => {
    ipcMain.handle(channel, async (event, ...args): Promise<AgentResult<unknown>> => {
      try {
        if (!trusted(event)) return { ok: false, code: "invalid" };
        return { ok: true, value: await action(...args) };
      } catch (error) {
        return { ok: false, code: error instanceof AgentStorageError ? error.code : "storage" };
      }
    });
  };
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
