import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Bot, Folder, Plus } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { AgentBuilder } from "./agent-builder";
import { deleteAgent, listAgents, saveAgent } from "./lib/agent-store";
import type { Agent } from "../../src/agents/agent.js";
import { BACKENDS } from "../../src/agents/agent-data.js";
import { useTheme } from "./lib/theme";
import { useHashRouter } from "./lib/hash-router";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./components/ui/dialog";
import { EmptyState, Hint } from "./shared";

const sections = [
  { route: "#/agents", label: S.nav.agentLibrary, icon: BookOpen },
  { route: "#/projects", label: S.nav.projects, icon: Folder },
];

export function App() {
  const [theme, setTheme] = useTheme();
  const router = useHashRouter();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loadError, setLoadError] = useState(false);
  const loadVersion = useRef(0);
  const [pendingDelete, setPendingDelete] = useState<Agent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const refresh = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const saved = await listAgents();
      if (version === loadVersion.current) { setAgents(saved); setLoadError(false); }
    } catch {
      if (version === loadVersion.current) setLoadError(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => { loadVersion.current++; };
  }, [refresh]);

  async function confirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await deleteAgent(pendingDelete.id);
      setAgents((current) => current.filter((agent) => agent.id !== pendingDelete.id));
      setPendingDelete(null);
      await refresh();
    } catch { setDeleteError(true); }
    finally { setDeleting(false); }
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
              <a href={route}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </a>
            </Button>
          ))}
        </nav>
        {agents.length > 0 && <section className="sidebar-library" aria-labelledby="sidebar-library-title">
          <h2 id="sidebar-library-title">{S.nav.agentLibrary}</h2>
          <ul className="library-list">
            {agents.map((agent, index) => <li key={`${agent.id}-${index}`}>
              <Card className="library-card">
                <span className="agent-avatar" data-color={agent.identity.color}><Bot aria-hidden="true" /></span>
                <h3>{agent.identity.name}</h3>
                <Hint>{agent.identity.role || S.library.noRole}</Hint>
                <Badge>{BACKENDS[agent.backend.id].label}</Badge>
                <Button type="button" size="sm" variant="outline" onClick={() => { setDeleteError(false); setPendingDelete(agent); }}>{S.library.delete}</Button>
              </Card>
            </li>)}
          </ul>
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
        {router.route === "#/agents/new" ? <AgentBuilder onDirtyChange={(dirty) => { router.dirty.current = dirty; }}
          onCancel={() => router.leave("#/")} onSaved={() => router.leave("#/")} onSave={async (agent, apiKey) => {
            const saved = await saveAgent(agent, apiKey);
            setAgents((current) => [...current.filter((agent) => agent.id !== saved.id), saved]);
            await refresh();
          }} /> : <>
          {router.route !== "#/projects" && <section aria-labelledby="agent-library-title">
            <Card className="gap-4 p-5">
              <h1 id="agent-library-title">{S.nav.agentLibrary}</h1>
              {agents.length > 0 ? <Hint>{S.library.saved}</Hint> : <EmptyState>
                <BookOpen aria-hidden="true" className="empty-icon" />
                <p>{S.home.noAgents}</p>
              </EmptyState>}
              <Button asChild className="self-start"><a href="#/agents/new"><Plus aria-hidden="true" />{S.home.newAgent}</a></Button>
            </Card>
          </section>}
          {router.route !== "#/agents" && <section aria-labelledby="projects-title">
            <Card className="gap-0 p-5">
              <h1 id="projects-title">{S.nav.projects}</h1>
              <EmptyState>
                <Folder aria-hidden="true" className="empty-icon" />
                <p>{S.home.noProjects}</p>
                <Button type="button"><Plus aria-hidden="true" />{S.home.newProject}</Button>
              </EmptyState>
            </Card>
          </section>}
        </>}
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
              <Button type="button" disabled={deleting} onClick={confirmDelete}>{S.library.delete}</Button>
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
