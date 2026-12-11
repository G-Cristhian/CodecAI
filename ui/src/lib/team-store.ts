import type { TeamInput, SavedTeam } from "../../../src/teams/team.js";
import { request } from "./bridge-request";

export function listTeams(): Promise<SavedTeam[]> {
  return request(() => window.loom.teams.list());
}

export function createTeam(input: TeamInput): Promise<SavedTeam> {
  return request(() => window.loom.teams.create(input));
}
