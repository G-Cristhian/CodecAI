import fs from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import { AgentFileStore } from "../src/agent-files.js";
import { ProjectFileStore } from "../src/project-files.js";
import type { LoomBridge } from "../src/agents/bridge.js";
import { agentInput, draft, fakeKeychain, files, ipcFixture } from "./agent-fixtures.js";

it("runs a sandbox-compatible preload through the IPC handlers and a real file store", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "loom-preload-"));
  try {
    const keychain = fakeKeychain();
    const store = new AgentFileStore(root, keychain);
    await store.initialize();
    const projects = new ProjectFileStore(root);
    await projects.initialize();
    const { invoke } = ipcFixture(store, projects);
    let bridge!: LoomBridge;
    const exposeInMainWorld = vi.fn((name, value) => { expect(name).toBe("loom"); bridge = value; });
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
    expect(Object.keys(bridge)).toEqual(["agents", "projects"]);
    expect(Object.keys(bridge.projects)).toEqual(["list", "create"]);
    expect(await bridge.projects.list()).toEqual({ ok: true, value: [] });
    const project = await bridge.projects.create({ type: "code", name: "Example" });
    expect(project.ok).toBe(true);
    if (!project.ok) throw new Error("Create failed");
    expect(project.value.id).toBe("example");
    expect(await bridge.projects.list()).toEqual({ ok: true, value: [project.value] });
    expect(Object.keys(bridge.agents)).toEqual(["list", "save", "delete"]);
    expect(await bridge.agents.list()).toEqual({ ok: true, value: [] });
    const saved = await bridge.agents.save(draft(), "secret-test-key");
    expect(saved.ok).toBe(true);
    if (!saved.ok) throw new Error("Save failed");
    expect(saved.value.id).toBe("ada");
    expect(saved.value.hasApiKey).toBe(true);
    expect(keychain.set).toHaveBeenCalledWith("ada", "secret-test-key");
    const date = new Date("2025-01-01T00:00:00.000Z");
    for (const file of files) await fs.utimes(join(root, "agents", "ada", file), date, date);
    expect(await bridge.agents.list()).toEqual({ ok: true, value: [{ ...saved.value, updatedAt: "2025-01-01T00:00:00.000Z" }] });
    const renamed = { ...agentInput(saved.value), identity: { ...saved.value.identity, name: "Renamed" } };
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"));
    const updated = await bridge.agents.save(renamed);
    expect(updated).toEqual({ ok: true, value: { ...renamed, folder: saved.value.folder, updatedAt: "2026-12-11T12:00:00.000Z" } });
    await fs.utimes(join(root, "agents", "ada", "identity.json"), date, date);
    expect(await bridge.agents.save(renamed)).toEqual({ ok: true, value: { ...renamed, folder: saved.value.folder, updatedAt: "2025-01-01T00:00:00.000Z" } });
    expect(await fs.readdir(join(root, "agents"))).toEqual(["ada"]);
    expect(await bridge.agents.delete("ada")).toEqual({ ok: true, value: undefined });
    expect(await fs.readdir(join(root, "agents"))).toEqual([]);
    expect(keychain.delete).toHaveBeenCalledWith("ada");
  } finally { vi.useRealTimers(); await fs.rm(root, { recursive: true, force: true }); }
});
