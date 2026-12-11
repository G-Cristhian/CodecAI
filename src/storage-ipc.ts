import type { IpcMain, WebContents } from "electron";
import { StorageError, type StorageResult } from "./storage-result.js";

export function storageHandler(ipcMain: Pick<IpcMain, "handle">, contents: WebContents) {
  return (channel: string, action: (...args: unknown[]) => Promise<unknown>) => {
    ipcMain.handle(channel, async (event, ...args): Promise<StorageResult<unknown>> => {
      try {
        if (contents.isDestroyed() || event.sender !== contents || event.senderFrame !== contents.mainFrame) {
          return { ok: false, code: "invalid" };
        }
        return { ok: true, value: await action(...args) };
      } catch (error) {
        return { ok: false, code: error instanceof StorageError ? error.code : "storage" };
      }
    });
  };
}
