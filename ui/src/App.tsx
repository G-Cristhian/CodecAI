import { useState } from "react";
import { BookOpen, Bot, Folder, Plus } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { AgentBuilder } from "./agent-builder";
import { listAgents, saveAgent } from "./lib/agent-store";
import { BACKENDS } from "./lib/agent-data";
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
  const [agents, setAgents] = useState(listAgents);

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
        {router.route === "#/agents/new" ? <AgentBuilder onDirtyChange={(dirty) => { router.dirty.current = dirty; }}
          onCancel={() => router.leave("#/")} onSave={(agent) => {
            setAgents(saveAgent(agent));
            router.leave("#/");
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
