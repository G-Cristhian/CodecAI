import fs from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import type { IpcMainInvokeEvent, WebContents } from "electron";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import { AgentFileStore } from "../src/agent-files.js";
import { registerAgentHandlers } from "../src/agent-ipc.js";
import type { CodecaiBridge } from "../src/agents/bridge.js";
import { draft, fakeKeychain } from "./agent-fixtures.js";

it("runs a sandbox-compatible preload through the IPC handlers and a real file store", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "codecai-preload-"));
  try {
    const keychain = fakeKeychain();
    const store = new AgentFileStore(root, keychain);
    await store.initialize();
    const pageUrl = "file:///test-app/ui/index.html";
    const contents = { isDestroyed: () => false, mainFrame: { url: pageUrl + "#/agents/new" } };
    const event = { sender: contents, senderFrame: contents.mainFrame } as unknown as IpcMainInvokeEvent;
    const handlers = new Map<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown>();
    registerAgentHandlers({ handle: (channel, handler) => { handlers.set(channel, handler); } }, contents as unknown as WebContents, pageUrl, store);
    const invoke = vi.fn(async (channel: string, ...args: unknown[]) => handlers.get(channel)!(event, ...args));
    let bridge!: CodecaiBridge;
    const exposeInMainWorld = vi.fn((name, value) => { expect(name).toBe("codecai"); bridge = value; });
    const require = vi.fn((name) => {
      // Electron's sandbox cannot load local files or Node builtins.
      expect(name).toBe("electron");
      return { contextBridge: { exposeInMainWorld }, ipcRenderer: { invoke } };
    });
    const output = join(root, "compiled");
    await promisify(execFile)(process.execPath, [
      fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url)),
      "--project", fileURLToPath(new URL("../tsconfig.json", import.meta.url)), "--outDir", output,
    ], { timeout: 10_000 });
    const compiled = await fs.readFile(join(output, "preload.cjs"), "utf8");
    const desktop = await fs.readFile(join(output, "desktop.js"), "utf8");
    expect(desktop).toContain('new URL("./preload.cjs", import.meta.url)');
    runInNewContext(compiled, { exports: {}, require });
    expect(require).toHaveBeenCalledExactlyOnceWith("electron");
    expect(exposeInMainWorld).toHaveBeenCalledOnce();
    expect(Object.keys(bridge)).toEqual(["agents"]);
    expect(Object.keys(bridge.agents)).toEqual(["list", "save", "delete"]);
    expect(await bridge.agents.list()).toEqual({ ok: true, value: [] });
    const saved = await bridge.agents.save(draft(), "secret-test-key");
    expect(saved.ok).toBe(true);
    if (!saved.ok) throw new Error("Save failed");
    expect(saved.value.id).toBe("ada");
    expect(saved.value.hasApiKey).toBe(true);
    expect(keychain.set).toHaveBeenCalledWith("ada", "secret-test-key");
    expect(await bridge.agents.list()).toEqual({ ok: true, value: [saved.value] });
    const renamed = { ...saved.value, identity: { ...saved.value.identity, name: "Renamed" } };
    expect(await bridge.agents.save(renamed)).toEqual({ ok: true, value: renamed });
    expect(await fs.readdir(join(root, "agents"))).toEqual(["ada"]);
    expect(await bridge.agents.delete("ada")).toEqual({ ok: true, value: undefined });
    expect(await fs.readdir(join(root, "agents"))).toEqual([]);
    expect(keychain.delete).toHaveBeenCalledWith("ada");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
