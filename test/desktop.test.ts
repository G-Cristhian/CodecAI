import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runDesktop } from "../src/desktop.js";
import { S } from "../src/strings.js";

function fixture() {
  const app = Object.assign(new EventEmitter(), {
    setName: vi.fn(),
    requestSingleInstanceLock: vi.fn(() => true),
    whenReady: vi.fn(async () => {}),
    quit: vi.fn(),
    exit: vi.fn(),
  });
  const loadFile = vi.fn(async (_path: string) => {});
  class Window extends EventEmitter {
    static instances: Window[] = [];
    webContents = Object.assign(new EventEmitter(), {
      setWindowOpenHandler: vi.fn(),
      session: { setPermissionRequestHandler: vi.fn() },
    });
    destroyed = false;
    minimized = false;
    isDestroyed = () => this.destroyed;
    isMinimized = () => this.minimized;
    restore = vi.fn();
    show = vi.fn();
    focus = vi.fn();
    setMenu = vi.fn();
    loadFile = loadFile;
    constructor(public options: Record<string, unknown>) {
      super();
      Window.instances.push(this);
    }
  }
  const Menu = { setApplicationMenu: vi.fn() };
  const dialog = { showErrorBox: vi.fn() };
  const electron = { app, BrowserWindow: Window, Menu, dialog } as unknown as Parameters<typeof runDesktop>[0];
  return { app, Window, Menu, dialog, loadFile, electron };
}

const signals = ["SIGINT", "SIGTERM"] as const;
let originalSignals: Map<NodeJS.Signals, NodeJS.SignalsListener[]>;
beforeEach(() => {
  originalSignals = new Map(signals.map((signal) => [signal, process.listeners(signal)]));
});
afterEach(() => {
  for (const [signal, original] of originalSignals) {
    for (const listener of process.listeners(signal)) {
      if (!original.includes(listener)) process.removeListener(signal, listener);
    }
  }
});

it("opens the local shell in an isolated window and handles desktop lifecycle", async () => {
  const f = fixture();
  const opening = runDesktop(f.electron);
  f.app.emit("second-instance");
  await opening;
  const window = f.Window.instances[0];
  expect(f.app.setName).toHaveBeenCalledWith(S.app.name);
  expect(window.options).toEqual({
    title: S.app.name,
    width: 1200,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    show: false,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  expect(window.loadFile).toHaveBeenCalledWith(expect.stringMatching(/\/ui\/index\.html$/));
  expect(window.show).toHaveBeenCalledOnce();
  expect(f.Menu.setApplicationMenu).toHaveBeenCalledWith(null);
  expect(window.setMenu).toHaveBeenCalledWith(null);
  const title = { preventDefault: vi.fn() };
  window.emit("page-title-updated", title);
  expect(title.preventDefault).toHaveBeenCalledOnce();
  for (const name of ["will-navigate", "will-redirect"]) {
    const event = { preventDefault: vi.fn() };
    window.webContents.emit(name, event, "https://example.com/");
    expect(event.preventDefault).toHaveBeenCalledOnce();
  }
  const popup = window.webContents.setWindowOpenHandler.mock.calls[0][0];
  expect(popup()).toEqual({ action: "deny" });
  const permission = vi.fn();
  window.webContents.session.setPermissionRequestHandler.mock.calls[0][0](null, "camera", permission);
  expect(permission).toHaveBeenCalledWith(false);
  window.minimized = true;
  f.app.emit("second-instance");
  expect(window.restore).toHaveBeenCalledOnce();
  expect(window.focus).toHaveBeenCalledOnce();
  expect(f.Window.instances).toHaveLength(1);
  window.destroyed = true;
  f.app.emit("second-instance");
  expect(window.focus).toHaveBeenCalledOnce();
  f.app.emit("window-all-closed");
  expect(f.app.quit).toHaveBeenCalledOnce();
  for (const signal of signals) process.emit(signal);
  expect(f.app.quit).toHaveBeenCalledTimes(3);
  expect(f.dialog.showErrorBox).not.toHaveBeenCalled();
});

it("quits before readiness or window creation when the single-instance lock fails", async () => {
  const f = fixture();
  f.app.requestSingleInstanceLock.mockReturnValue(false);
  await runDesktop(f.electron);
  expect(f.app.quit).toHaveBeenCalledOnce();
  expect(f.app.whenReady).not.toHaveBeenCalled();
  expect(f.Window.instances).toHaveLength(0);
  expect(f.loadFile).not.toHaveBeenCalled();
  expect(f.dialog.showErrorBox).not.toHaveBeenCalled();
});

it("reports a failed load with fixed wording and exits without showing the window", async () => {
  const f = fixture();
  f.loadFile.mockRejectedValue(new Error("private load details"));
  await runDesktop(f.electron);
  expect(f.dialog.showErrorBox).toHaveBeenCalledExactlyOnceWith(S.app.name, S.app.openFailed);
  expect(f.app.exit).toHaveBeenCalledExactlyOnceWith(1);
  expect(f.Window.instances[0].show).not.toHaveBeenCalled();
});
