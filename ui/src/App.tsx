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
import { EmptyState } from "./shared";

const sections = [
  { id: "agent-library", label: S.nav.agentLibrary, icon: BookOpen, emptyText: S.home.noAgents, buttonText: S.home.newAgent },
  { id: "projects", label: S.nav.projects, icon: Folder, emptyText: S.home.noProjects, buttonText: S.home.newProject },
];

export function App() {
  const [theme, setTheme] = useTheme();
  const [view, setView] = useState<"home" | "builder">("home");
  const [agents, setAgents] = useState(listAgents);

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <span className="wordmark">{S.app.name}</span>
      </header>
      <aside className="app-sidebar">
        <nav className="main-nav">
          {sections.map(({ id, label, icon: Icon }) => (
            <Button key={id} asChild variant="ghost" size="sm">
              <a href={`#${id}`} onClick={() => setView("home")}>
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
              <Card className="library-card">
                <span className="agent-avatar" data-color={agent.identity.color}><Bot aria-hidden="true" /></span>
                <h3>{agent.identity.name}</h3>
                <p className="hint">{agent.identity.role || S.library.noRole}</p>
                <Badge variant="secondary">{BACKENDS[agent.backend.id].label}</Badge>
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
          className="theme-switch"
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
        {view === "builder" ? <AgentBuilder onCancel={() => setView("home")} onSave={(agent) => {
          setAgents(saveAgent(agent));
          setView("home");
        }} /> : sections.map(({ id, label, icon: Icon, emptyText, buttonText }, index) => {
          const Heading = index === 0 ? "h1" : "h2";
          return (
            <section key={id} id={id} aria-labelledby={`${id}-title`}>
              <Card className="gap-0 p-5">
                <Heading id={`${id}-title`}>{label}</Heading>
                {id === "agent-library" && agents.length > 0 ? <div className="saved-home">
                  <p className="hint">{S.library.saved}</p>
                  <Button type="button" onClick={() => setView("builder")}><Plus aria-hidden="true" />{S.home.newAgent}</Button>
                </div> : <EmptyState>
                  <Icon aria-hidden="true" className="empty-icon" />
                  <p>{emptyText}</p>
                  <Button type="button" onClick={id === "agent-library" ? () => setView("builder") : undefined}>
                    <Plus aria-hidden="true" />
                    {buttonText}
                  </Button>
                </EmptyState>}
              </Card>
            </section>
          );
        })}
      </main>
    </div>
  );
}
