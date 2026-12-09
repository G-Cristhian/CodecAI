import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";
import type { AgentFileStore } from "./agent-files.js";
import { AgentStoreError } from "./agent-errors.js";
import type { AgentResult } from "./agents/bridge.js";
import { validAgentId, validAgentInput, validApiKey } from "./agents/agent-validation.js";

export function registerAgentHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  contents: WebContents,
  pageUrl: string,
  store: Pick<AgentFileStore, "list" | "save" | "delete">,
): void {
  const trusted = (event: IpcMainInvokeEvent) => {
    if (contents.isDestroyed() || event.sender !== contents || !event.senderFrame
      || event.senderFrame !== contents.mainFrame) return false;
    try {
      const url = new URL(event.senderFrame.url);
      url.hash = "";
      return url.href === pageUrl;
    } catch { return false; }
  };
  const handle = (channel: string, action: (...args: unknown[]) => Promise<unknown>) => {
    ipcMain.handle(channel, async (event, ...args): Promise<AgentResult<unknown>> => {
      try {
        if (!trusted(event)) return { ok: false, code: "invalid" };
        return { ok: true, value: await action(...args) };
      } catch (error) {
        return { ok: false, code: error instanceof AgentStoreError ? error.code : "storage" };
      }
    });
  };
  handle("agents:list", async (...args) => {
    if (args.length) throw new AgentStoreError("invalid");
    return store.list();
  });
  handle("agents:save", async (...args) => {
    const [agent, apiKey] = args;
    if (args.length < 1 || args.length > 2 || !validAgentInput(agent) || !validApiKey(apiKey)) {
      throw new AgentStoreError("invalid");
    }
    return store.save(agent, apiKey);
  });
  handle("agents:delete", async (...args) => {
    if (args.length !== 1 || !validAgentId(args[0])) throw new AgentStoreError("invalid");
    return store.delete(args[0]);
  });
}
