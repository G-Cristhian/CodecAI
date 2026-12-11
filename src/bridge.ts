import type { AgentBridge } from "./agents/bridge.js";
import type { ProjectBridge } from "./projects/bridge.js";
import type { TeamBridge } from "./teams/bridge.js";

export interface LoomBridge { agents: AgentBridge; projects: ProjectBridge; teams: TeamBridge }
