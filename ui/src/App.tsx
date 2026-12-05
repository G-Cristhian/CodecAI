import { BookOpen, Folder, Plus } from "lucide-react";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { useTheme } from "./lib/theme";

export function App() {
  const [theme, setTheme] = useTheme();

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <span className="wordmark">{S.app.name}</span>
      </header>
      <aside className="app-sidebar">
        <nav className="main-nav">
          <Button asChild variant="ghost" size="sm">
            <a href="#agent-library">
              <BookOpen aria-hidden="true" />
              <span>{S.nav.agentLibrary}</span>
            </a>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href="#projects">
              <Folder aria-hidden="true" />
              <span>{S.nav.projects}</span>
            </a>
          </Button>
        </nav>
        <div className="theme-switch" role="group" aria-label={S.theme.label}>
          {(["auto", "light", "dark"] as const).map((value) => (
            <Button
              key={value}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={theme === value}
              data-state={theme === value ? "on" : "off"}
              onClick={() => setTheme(value)}
            >
              {S.theme[value]}
            </Button>
          ))}
        </div>
      </aside>
      <main className="page-content">
        <section id="agent-library" className="panel" aria-labelledby="agent-library-title">
          <h1 id="agent-library-title">{S.nav.agentLibrary}</h1>
          <div className="empty-state">
            <BookOpen aria-hidden="true" className="empty-icon" />
            <p>{S.home.noAgents}</p>
            {/* Creation buttons intentionally have no handlers in this shell. */}
            <Button type="button">
              <Plus aria-hidden="true" />
              {S.home.newAgent}
            </Button>
          </div>
        </section>
        <section id="projects" className="panel" aria-labelledby="projects-title">
          <h2 id="projects-title">{S.nav.projects}</h2>
          <div className="empty-state">
            <Folder aria-hidden="true" className="empty-icon" />
            <p>{S.home.noProjects}</p>
            <Button type="button">
              <Plus aria-hidden="true" />
              {S.home.newProject}
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
