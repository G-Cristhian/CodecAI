import fs from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Agent, AgentInput } from "./agents/agent.js";
import { agentSlug, recoverAgent, validAgentId, validAgentInput, validApiKey } from "./agents/agent-validation.js";
import { configToHarness, harnessToConfig } from "./agents/harness-config.js";
import { AgentStoreError } from "./agent-errors.js";
import type { Keychain } from "./keychain.js";

const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const missing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "ENOENT";
const keyReference = (value: unknown) => value !== null && typeof value === "object"
  && "apiKey" in value && value.apiKey === "keychain";

export class AgentFileStore {
  private readonly agentsDirectory: string;
  private writes: Promise<unknown> = Promise.resolve();

  constructor(private readonly root: string, private readonly keychain: Keychain) {
    this.agentsDirectory = resolve(root, "agents");
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.agentsDirectory, { recursive: true });
    await this.directory(this.agentsDirectory);
    await fs.mkdir(join(this.root, "projects"), { recursive: true });
  }

  private queued<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writes.then(operation).catch((error: unknown) => {
      throw error instanceof AgentStoreError ? error : new AgentStoreError("storage");
    });
    this.writes = result.catch(() => {});
    return result;
  }

  private folder(id: unknown): string {
    if (!validAgentId(id)) throw new AgentStoreError("invalid");
    const folder = resolve(this.agentsDirectory, id);
    if (dirname(folder) !== this.agentsDirectory) throw new AgentStoreError("invalid");
    return folder;
  }

  private async directory(path: string): Promise<void> {
    if (!(await fs.lstat(path)).isDirectory()) throw new AgentStoreError("storage");
  }

  private async exists(path: string): Promise<boolean> {
    try { await fs.lstat(path); return true; }
    catch (error) { if (missing(error)) return false; throw error; }
  }

  private async readFile(path: string): Promise<string | undefined> {
    try {
      // Files edited outside the app may be malformed, but links must never be followed.
      if (!(await fs.lstat(path)).isFile()) return undefined;
      return await fs.readFile(path, "utf8");
    } catch (error) { if (missing(error)) return undefined; throw error; }
  }

  private async readJson(path: string): Promise<unknown> {
    const raw = await this.readFile(path);
    try { return raw === undefined ? undefined : JSON.parse(raw); }
    catch { return undefined; }
  }

  private async readAgent(id: string): Promise<Agent | null> {
    const folder = this.folder(id);
    const [identity, backend, config, skills, tools] = await Promise.all([
      this.readJson(join(folder, "identity.json")), this.readJson(join(folder, "backend.json")),
      this.readFile(join(folder, "harness.md")), this.readJson(join(folder, "skills.json")),
      this.readJson(join(folder, "tools.json")),
    ]);
    let memory: unknown;
    const memoryDirectory = join(folder, "memory");
    if (await this.exists(memoryDirectory) && (await fs.lstat(memoryDirectory)).isDirectory()) {
      memory = await this.readJson(join(memoryDirectory, "config.json"));
    }
    const harness = config === undefined ? undefined : configToHarness(config);
    return recoverAgent({
      id, identity, backend, skills, tools, memory,
      harness: harness?.ok ? harness.harness : undefined,
      createdAt: identity && typeof identity === "object" && "createdAt" in identity ? identity.createdAt : undefined,
      hasApiKey: keyReference(backend),
    });
  }

  list(): Promise<Agent[]> {
    return this.queued(async () => {
      if (!await this.exists(this.agentsDirectory)) return [];
      await this.directory(this.agentsDirectory);
      const agents: Agent[] = [];
      for (const entry of await fs.readdir(this.agentsDirectory, { withFileTypes: true })) {
        if (!entry.isDirectory() || !validAgentId(entry.name)) continue;
        const agent = await this.readAgent(entry.name);
        if (agent) agents.push(agent);
      }
      return agents.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
    });
  }

  private files(agent: Agent): Record<string, string> {
    return {
      "identity.json": json({ ...agent.identity, createdAt: agent.createdAt }),
      "harness.md": harnessToConfig(agent.harness),
      "skills.json": json(agent.skills),
      "tools.json": json(agent.tools),
      "memory/config.json": json(agent.memory),
      // Publish a new key reference only after all other files have been written.
      "backend.json": json({ ...agent.backend, apiKey: agent.hasApiKey ? "keychain" : null }),
    };
  }

  private async updateFile(path: string, content: string): Promise<void> {
    if (await this.readFile(path) === content) return;
    const temporary = join(dirname(path), `.tmp-${randomUUID()}`);
    try {
      await fs.writeFile(temporary, content, { encoding: "utf8", flag: "wx", mode: 0o600 });
      await fs.rename(temporary, path);
    } finally { await fs.rm(temporary, { force: true }); }
  }

  save(input: AgentInput, apiKey?: string): Promise<Agent> {
    // Snapshot before queuing so callers cannot mutate a pending save.
    if (!validAgentInput(input) || !validApiKey(apiKey)) return Promise.reject(new AgentStoreError("invalid"));
    const snapshot = structuredClone(input);
    return this.queued(async () => {
      await this.directory(this.agentsDirectory);
      const updating = "id" in snapshot;
      let id: string;
      let existing: Agent | null = null;
      if (updating) {
        id = snapshot.id;
        const folder = this.folder(id);
        if (!await this.exists(folder)) throw new AgentStoreError("invalid");
        await this.directory(folder);
        existing = await this.readAgent(id);
        if (!existing) throw new AgentStoreError("invalid");
        const memory = join(folder, "memory");
        if (await this.exists(memory)) await this.directory(memory);
      } else {
        const slug = agentSlug(snapshot.identity.name);
        id = slug;
        for (let suffix = 2; await this.exists(this.folder(id)); suffix++) id = `${slug}-${suffix}`;
      }
      const agent: Agent = {
        ...snapshot, id, createdAt: existing?.createdAt ?? new Date().toISOString(),
        hasApiKey: !!apiKey || (existing?.hasApiKey ?? false),
      };
      let previousKey: string | undefined;
      if (apiKey) {
        try {
          if (!this.keychain.available()) throw new AgentStoreError("keychain");
          if (existing?.hasApiKey) previousKey = this.keychain.get(id);
          this.keychain.set(id, apiKey);
        } catch { throw new AgentStoreError("keychain"); }
      }
      let temporary: string | undefined;
      try {
        const folder = this.folder(id);
        const files = this.files(agent);
        if (updating) {
          await fs.mkdir(join(folder, "memory"), { recursive: true });
          for (const [name, content] of Object.entries(files)) await this.updateFile(join(folder, name), content);
        } else {
          temporary = await fs.mkdtemp(join(this.agentsDirectory, ".tmp-"));
          await fs.mkdir(join(temporary, "memory"));
          for (const [name, content] of Object.entries(files)) {
            await fs.writeFile(join(temporary, name), content, { encoding: "utf8", flag: "wx", mode: 0o600 });
          }
          await fs.rename(temporary, folder);
          temporary = undefined;
        }
        return agent;
      } catch (error) {
        if (apiKey) {
          try {
            if (previousKey !== undefined) this.keychain.set(id, previousKey);
            else this.keychain.delete(id);
          } catch { /* Cleanup is best effort; never propagate keychain tool output. */ }
        }
        throw error;
      } finally {
        if (temporary) await fs.rm(temporary, { recursive: true, force: true });
      }
    });
  }

  delete(id: string): Promise<void> {
    return this.queued(async () => {
      const folder = this.folder(id);
      await this.directory(this.agentsDirectory);
      if (await this.exists(folder)) {
        await this.directory(folder);
        await fs.rm(folder, { recursive: true });
      }
      try { this.keychain.delete(id); } catch { /* The folder is already removed. */ }
    });
  }
}
