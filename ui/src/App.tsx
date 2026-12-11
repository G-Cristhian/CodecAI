import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BookOpen, Folder, Files, MessageSquare, Plus, Settings, Users } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { AgentBuilder } from "./agent-builder";
import { AgentEdit } from "./agent-edit";
import { AgentProfile } from "./agent-profile";
import { ProjectCreator } from "./project-creator";
import { TeamCreator } from "./team-creator";
import { TypedItemList } from "./typed-item-list";
import { createTeam, listTeams } from "./lib/team-store";
import { compareTeams, type TeamInput, type SavedTeam } from "../../src/teams/team.js";
import { createProject, listProjects } from "./lib/project-store";
import { compareProjects, type ProjectInput, type SavedProject } from "../../src/projects/project.js";
import { deleteAgent, listAgents, saveAgent } from "./lib/agent-store";
import type { AgentInput, SavedAgent } from "../../src/agents/agent.js";
import { modelLabel } from "../../src/agents/agent-data.js";
import { useTheme } from "./lib/theme";
import { NEW_AGENT_ROUTE, NEW_PROJECT_ROUTE, NEW_TEAM_ROUTE, agentPath, parseAgentRoute, useHashRouter } from "./lib/hash-router";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./components/ui/dialog";
import { EmptyState, Hint } from "./shared";

const sections = [
  { route: "#/agents", label: S.nav.agentLibrary, icon: BookOpen },
  { route: "#/projects", label: S.nav.projects, icon: Folder },
  { route: "#/teams", label: S.nav.teams, icon: Users },
  { route: "#/sessions", placeholder: true, label: S.nav.sessions, icon: MessageSquare },
  { route: "#/files", placeholder: true, label: S.nav.files, icon: Files },
  { route: "#/settings", placeholder: true, label: S.nav.settings, icon: Settings },
];

function mergeProjects(current: SavedProject[], incoming: SavedProject[]): SavedProject[] {
  return [...new Map([...current, ...incoming].map((project) => [project.id, project])).values()].sort(compareProjects);
}

function mergeTeams(current: SavedTeam[], incoming: SavedTeam[]): SavedTeam[] {
  return [...new Map([...current, ...incoming].map((team) => [team.id, team])).values()].sort(compareTeams);
}

export function App() {
  const [theme, setTheme] = useTheme();
  const router = useHashRouter();
  const [agents, setAgents] = useState<SavedAgent[]>([]);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [projectLoadError, setProjectLoadError] = useState(false);
  const [teams, setTeams] = useState<SavedTeam[]>([]);
  const [teamLoadError, setTeamLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SavedAgent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void listAgents().then((saved) => {
      if (!cancelled) setAgents(saved);
    }).catch(() => {
      if (!cancelled) setLoadError(true);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listProjects().then((saved) => {
      if (!cancelled) setProjects((current) => mergeProjects(current, saved));
    }).catch(() => {
      if (!cancelled) setProjectLoadError(true);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listTeams().then((saved) => {
      if (!cancelled) setTeams((current) => mergeTeams(current, saved));
    }).catch(() => {
      if (!cancelled) setTeamLoadError(true);
    });
    return () => { cancelled = true; };
  }, []);

  async function confirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await deleteAgent(pendingDelete.id);
      setAgents((current) => current.filter((agent) => agent.id !== pendingDelete.id));
      setPendingDelete(null);
      router.leave("#/");
    } catch { setDeleteError(true); }
    finally { setDeleting(false); }
  }

  const agentRoute = parseAgentRoute(router.route);
  const activeAgent = agents.find((agent) => agent.id === agentRoute?.id);
  const placeholder = sections.find((section) => section.route === router.route && section.placeholder);

  async function persistAgent(agent: AgentInput, apiKey?: string) {
    const saved = await saveAgent(agent, apiKey);
    setAgents((current) => current.some((agent) => agent.id === saved.id)
      ? current.map((agent) => agent.id === saved.id ? saved : agent) : [...current, saved]);
  }
  const onDirtyChange = useCallback((dirty: boolean) => { router.dirty.current = dirty; }, [router.dirty]);

  async function persistProject(input: ProjectInput) {
    const saved = await createProject(input);
    setProjects((current) => mergeProjects(current, [saved]));
  }

  async function persistTeam(input: TeamInput) {
    const saved = await createTeam(input);
    setTeams((current) => mergeTeams(current, [saved]));
  }

  let content: ReactNode;
  if (router.route === NEW_AGENT_ROUTE) {
    content = <AgentBuilder onDirtyChange={onDirtyChange} onSave={persistAgent}
      onExit={() => router.leave("#/")} />;
  } else if (router.route === NEW_PROJECT_ROUTE) {
    content = <ProjectCreator onDirtyChange={onDirtyChange} onSave={persistProject} onExit={() => router.leave("#/")} />;
  } else if (router.route === NEW_TEAM_ROUTE) {
    content = <TeamCreator agents={agents} onDirtyChange={onDirtyChange} onSave={persistTeam} onExit={() => router.leave("#/")} />;
  } else if (agentRoute && !activeAgent) {
    content = <Card className="panel"><EmptyState><p>{loading ? S.profile.loading : S.profile.notFound}</p>
      {!loading && <Button asChild variant="outline"><a href="#/">{S.profile.home}</a></Button>}
    </EmptyState></Card>;
  } else if (activeAgent && agentRoute?.editing) {
    content = <AgentEdit key={activeAgent.id} agent={activeAgent} onDirtyChange={onDirtyChange}
      onExit={() => router.leave(agentPath(activeAgent.id))}
      onSave={(draft, apiKey) => persistAgent({ ...draft, id: activeAgent.id, createdAt: activeAgent.createdAt, hasApiKey: activeAgent.hasApiKey }, apiKey)} />;
  } else if (activeAgent) {
    content = <AgentProfile key={activeAgent.id} agent={activeAgent}
      onDelete={() => { setDeleteError(false); setPendingDelete(activeAgent); }} />;
  } else if (placeholder) {
    content = <Card className="panel"><h1>{placeholder.label}</h1><EmptyState>
      <placeholder.icon aria-hidden="true" className="empty-icon" /><p>{S.placeholder.comingSoon}</p>
    </EmptyState></Card>;
  } else {
    content = <>
      {router.route !== "#/projects" && router.route !== "#/teams" && <section aria-labelledby="agent-library-title">
        <Card className="gap-4 p-5">
          <h1 id="agent-library-title">{S.nav.agentLibrary}</h1>
          {agents.length > 0 ? <Hint>{S.library.saved}</Hint> : <EmptyState>
            <BookOpen aria-hidden="true" className="empty-icon" />
            <p>{S.home.noAgents}</p>
          </EmptyState>}
          <Button asChild className="self-start"><a href={NEW_AGENT_ROUTE}><Plus aria-hidden="true" />{S.home.newAgent}</a></Button>
        </Card>
      </section>}
      {router.route !== "#/agents" && router.route !== "#/teams" && <section aria-labelledby="projects-title">
        <Card className="gap-4 p-5">
          <h1 id="projects-title">{S.nav.projects}</h1>
          {projects.length ? <Hint>{S.projects.saved}</Hint> : <EmptyState>
            <Folder aria-hidden="true" className="empty-icon" />
            <p>{S.home.noProjects}</p>
          </EmptyState>}
          <Button asChild className="self-start"><a href={NEW_PROJECT_ROUTE}><Plus aria-hidden="true" />{S.home.newProject}</a></Button>
        </Card>
      </section>}
      {router.route !== "#/agents" && router.route !== "#/projects" && <section aria-labelledby="teams-title">
        <Card className="gap-4 p-5">
          <h1 id="teams-title">{S.nav.teams}</h1>
          {teams.length ? <Hint>{S.teams.saved}</Hint> : <EmptyState>
            <Users aria-hidden="true" className="empty-icon" />
            <p>{S.home.noTeams}</p>
          </EmptyState>}
          <Button asChild className="self-start"><a href={NEW_TEAM_ROUTE}><Plus aria-hidden="true" />{S.home.newTeam}</a></Button>
        </Card>
      </section>}
    </>;
  }

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <span className="wordmark">{S.app.name}</span>
      </header>
      <aside className="app-sidebar">
        <nav className="main-nav">
          {sections.map(({ route, label, icon: Icon }) => (
            <Button key={route} asChild variant="ghost" size="sm">
              <a href={route} aria-current={router.route === route ? "page" : undefined}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </a>
            </Button>
          ))}
        </nav>
        {agents.length > 0 && <section className="sidebar-library" aria-labelledby="sidebar-library-title">
          <h2 id="sidebar-library-title">{S.nav.agentLibrary}</h2>
          <ul className="library-list">
            {agents.map((agent) => <li key={agent.id}>
              <a href={agentPath(agent.id)} aria-current={activeAgent?.id === agent.id ? "page" : undefined} className="library-link">
                <Card className="library-card">
                  <div className="library-name"><span className="agent-dot" data-color={agent.identity.color} aria-hidden="true" /><h3>{agent.identity.name}</h3></div>
                  <Hint className="line-clamp-2">{agent.identity.role || S.library.noRole}</Hint>
                  <Badge>{modelLabel(agent.backend)}</Badge>
                </Card>
              </a>
            </li>)}
          </ul>
        </section>}
        {projects.length > 0 && <section className="sidebar-library" aria-labelledby="sidebar-projects-title">
          <h2 id="sidebar-projects-title">{S.nav.projects}</h2>
          <TypedItemList items={projects} />
        </section>}
        {teams.length > 0 && <section className="sidebar-library" aria-labelledby="sidebar-teams-title">
          <h2 id="sidebar-teams-title">{S.nav.teams}</h2>
          <TypedItemList items={teams} />
        </section>}
        <ToggleGroup.Root
          type="single"
          value={theme}
          onValueChange={(value) => {
            if (value === "auto" || value === "light" || value === "dark") setTheme(value);
          }}
          className="theme-switch segmented-switch"
          aria-label={S.theme.label}
        >
          {(["auto", "light", "dark"] as const).map((value) => (
            <ToggleGroup.Item key={value} value={value}>
              {S.theme[value]}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </aside>
      <main className="page-content">
        {loadError && <Hint error>{S.library.loadError}</Hint>}
        {projectLoadError && <Hint error>{S.projects.loadError}</Hint>}
        {teamLoadError && <Hint error>{S.teams.loadError}</Hint>}
        {content}
        <Dialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open && !deleting) setPendingDelete(null); }}>
          <DialogContent className="confirm-dialog">
            <DialogHeader>
              <DialogTitle>{S.library.deleteTitle}</DialogTitle>
              <DialogDescription>{S.library.deleteDescription}</DialogDescription>
            </DialogHeader>
            <p>{pendingDelete?.identity.name}</p>
            {deleteError && <Hint error>{S.library.deleteError}</Hint>}
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline" disabled={deleting}>{S.library.keep}</Button></DialogClose>
              <Button type="button" variant="destructive" disabled={deleting} onClick={confirmDelete}>{S.library.delete}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={router.pendingRoute !== null} onOpenChange={(open) => { if (!open) router.stay(); }}>
          <DialogContent className="confirm-dialog">
            <DialogHeader>
              <DialogTitle>{S.builder.leaveTitle}</DialogTitle>
              <DialogDescription>{S.builder.leaveDescription}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">{S.builder.stay}</Button></DialogClose>
              <Button type="button" onClick={() => { if (router.pendingRoute) router.leave(router.pendingRoute); }}>{S.builder.discard}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
