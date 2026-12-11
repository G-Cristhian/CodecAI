import { join } from "node:path";
import { SafeDirectory, json } from "./safe-directory.js";
import { StorageError } from "./storage-result.js";
import { nameSlug } from "./text-validation.js";
import { compareTeams, type SavedTeam, type Team } from "./teams/team.js";
import { normalizeTeam, normalizeSavedTeam } from "./teams/team-validation.js";

export class TeamFileStore extends SafeDirectory {
  private readonly directory: string;

  constructor(root: string) {
    super(root);
    this.directory = join(this.root, "teams");
  }

  async initialize(): Promise<void> {
    await this.ensureDirectory(this.root);
    await this.ensureDirectory(this.directory);
    await this.sweepTemp(this.directory);
  }

  list(): Promise<SavedTeam[]> {
    return this.queued(async () => (await this.listJsonFolders(this.directory, "team.json", normalizeSavedTeam)).sort(compareTeams));
  }

  async create(input: unknown): Promise<SavedTeam> {
    const normalized = normalizeTeam(input);
    return this.queued(async () => {
      for (const { agentSlug } of normalized.members) {
        if (!(await this.stat(join(this.root, "agents", agentSlug)))?.isDirectory()) throw new StorageError("invalid");
      }
      const team: Team = { ...normalized, createdAt: new Date().toISOString() };
      const id = await this.createUniqueFolder(this.directory, nameSlug(team.name, "team"), { "team.json": json(team) });
      return { ...team, id };
    });
  }
}
