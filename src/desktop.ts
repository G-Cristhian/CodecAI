import type * as Electron from "electron";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { AgentFileStore } from "./agent-files.js";
import { registerAgentHandlers } from "./agent-ipc.js";
import { createSystemKeychain } from "./keychain.js";
import { S } from "./strings.js";

type Desktop = Pick<typeof Electron, "app" | "BrowserWindow" | "Menu" | "dialog" | "ipcMain">;

export async function runDesktop({ app, BrowserWindow, Menu, dialog, ipcMain }: Desktop): Promise<void> {
  app.setName(S.app.name);
  try {
    const userData = join(app.getPath("appData"), "CodecAI");
    // Set the path synchronously before Electron is ready and before taking the lock.
    mkdirSync(userData, { recursive: true });
    app.setPath("userData", userData);
    if (!app.requestSingleInstanceLock()) {
      app.quit();
      return;
    }
    let window: Electron.BrowserWindow | undefined;
    app.on("second-instance", () => {
      if (!window || window.isDestroyed()) return;
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
    });
    // Like Codec, closing the window quits on every platform.
    app.on("window-all-closed", () => app.quit());
    for (const signal of ["SIGINT", "SIGTERM"] as const) {
      process.on(signal, () => app.quit());
    }
    await app.whenReady();
    const store = new AgentFileStore(app.getPath("userData"), createSystemKeychain());
    await store.initialize();
    Menu.setApplicationMenu(null);
    window = new BrowserWindow({
      title: S.app.name,
      width: 1200,
      height: 820,
      minWidth: 720,
      minHeight: 520,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        preload: fileURLToPath(new URL("./preload.cjs", import.meta.url)),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const page = new URL("./ui/index.html", import.meta.url);
    registerAgentHandlers(ipcMain, window.webContents, page.href, store);
    window.setMenu(null);
    window.on("page-title-updated", (event) => event.preventDefault());
    window.webContents.on("will-navigate", (event) => event.preventDefault());
    window.webContents.on("will-redirect", (event) => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    await window.loadFile(fileURLToPath(page));
    if (!window.isDestroyed()) window.show();
  } catch {
    dialog.showErrorBox(S.app.name, S.app.openFailed);
    app.exit(1);
  }
}
