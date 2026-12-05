/** Shared UI wording, grouped by the part of the shell that uses it. */
export const S = {
  app: {
    name: "CodecAI",
    openFailed: "CodecAI could not open. Close the app and try again.",
  },
  nav: { agentLibrary: "Agent Library", projects: "Projects" },
  home: {
    noAgents: "You have not created any agents yet.",
    newAgent: "New Agent",
    noProjects: "You have not added any projects yet.",
    newProject: "New Project",
  },
  theme: { label: "Theme", auto: "Auto", light: "Light", dark: "Dark" },
} as const;
