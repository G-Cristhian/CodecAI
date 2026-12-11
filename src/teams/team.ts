import type { ProjectType } from "../projects/project.js";

export const MAX_TEAM_MEMBERS = 50;
export interface TeamMember { agentSlug: string; roleLabel: string }
export interface TeamInput {
  name: string;
  type: ProjectType;
  description?: string;
  members: TeamMember[];
}
export type Team = TeamInput & { description: string; createdAt: string };
export type SavedTeam = Team & { id: string };

export function compareTeams(a: SavedTeam, b: SavedTeam): number {
  return a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name);
}
