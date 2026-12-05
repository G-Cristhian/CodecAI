import type * as Electron from "electron";
import { fileURLToPath } from "node:url";
import { S } from "./strings.js";

type Desktop = Pick<typeof Electron, "app" | "BrowserWindow" | "Menu" | "dialog">;

export async function runDesktop({ app, BrowserWindow, Menu, dialog }: Desktop): Promise<void> {
  app.setName(S.app.name);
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

  try {
    await app.whenReady();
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
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    window.setMenu(null);
    window.on("page-title-updated", (event) => event.preventDefault());
    window.webContents.on("will-navigate", (event) => event.preventDefault());
    window.webContents.on("will-redirect", (event) => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    await window.loadFile(fileURLToPath(new URL("./ui/index.html", import.meta.url)));
    if (!window.isDestroyed()) window.show();
  } catch {
    dialog.showErrorBox(S.app.name, S.app.openFailed);
    app.exit(1);
  }
}
