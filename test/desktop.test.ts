import { expect, it, vi } from "vitest";
import { S } from "../src/strings.js";

const desktop = vi.hoisted(() => {
  const window = {
    setMenu: vi.fn(),
    on: vi.fn(),
    loadFile: vi.fn().mockResolvedValue(undefined),
    isDestroyed: vi.fn().mockReturnValue(false),
    isMinimized: vi.fn().mockReturnValue(true),
    restore: vi.fn(),
    show: vi.fn(),
    focus: vi.fn(),
    webContents: {
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      session: { setPermissionRequestHandler: vi.fn() },
    },
  };
  return {
    window,
    BrowserWindow: vi.fn(function () { return window; }),
    app: {
      setName: vi.fn(),
      requestSingleInstanceLock: vi.fn().mockReturnValue(true),
      on: vi.fn(),
      quit: vi.fn(),
      exit: vi.fn(),
      whenReady: vi.fn().mockResolvedValue(undefined),
    },
    Menu: { setApplicationMenu: vi.fn() },
    dialog: { showErrorBox: vi.fn() },
  };
});
vi.mock("electron", () => desktop);

it("opens the local shell in an isolated window and handles desktop lifecycle", async () => {
  const signals = new Map((["SIGINT", "SIGTERM"] as const).map((signal) => [signal, process.listeners(signal)] as const));
  try {
    await import("../src/app.js");
    await vi.waitFor(() => expect(desktop.window.show).toHaveBeenCalledOnce());
    expect(desktop.app.setName).toHaveBeenCalledWith(S.app.name);
    expect(desktop.BrowserWindow).toHaveBeenCalledWith(expect.objectContaining({
      title: S.app.name,
      webPreferences: {
        preload: expect.stringMatching(/\/preload\.cjs$/),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    }));
    expect(desktop.window.loadFile).toHaveBeenCalledWith(expect.stringMatching(/\/ui\/index\.html$/));
    expect(desktop.Menu.setApplicationMenu).toHaveBeenCalledWith(null);
    const popup = desktop.window.webContents.setWindowOpenHandler.mock.calls[0][0];
    expect(popup()).toEqual({ action: "deny" });
    for (const [, handler] of desktop.window.webContents.on.mock.calls) {
      const event = { preventDefault: vi.fn() };
      handler(event);
      expect(event.preventDefault).toHaveBeenCalledOnce();
    }
    const permission = vi.fn();
    desktop.window.webContents.session.setPermissionRequestHandler.mock.calls[0][0](null, "camera", permission);
    expect(permission).toHaveBeenCalledWith(false);
    const event = (name: string) => desktop.app.on.mock.calls.find(([key]) => key === name)![1]();
    event("second-instance");
    expect(desktop.window.restore).toHaveBeenCalledOnce();
    expect(desktop.window.focus).toHaveBeenCalledOnce();
    event("window-all-closed");
    expect(desktop.app.quit).toHaveBeenCalledOnce();
    expect(desktop.dialog.showErrorBox).not.toHaveBeenCalled();
  } finally {
    for (const [signal, original] of signals) {
      for (const listener of process.listeners(signal)) {
        if (!original.includes(listener)) process.removeListener(signal, listener);
      }
    }
  }
});
