import { BookOpen, Folder, Plus } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { useTheme } from "./lib/theme";
import { EmptyState } from "./shared";

const sections = [
  { id: "agent-library", label: S.nav.agentLibrary, icon: BookOpen, emptyText: S.home.noAgents, buttonText: S.home.newAgent },
  { id: "projects", label: S.nav.projects, icon: Folder, emptyText: S.home.noProjects, buttonText: S.home.newProject },
];

export function App() {
  const [theme, setTheme] = useTheme();

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <span className="wordmark">{S.app.name}</span>
      </header>
      <aside className="app-sidebar">
        <nav className="main-nav">
          {sections.map(({ id, label, icon: Icon }) => (
            <Button key={id} asChild variant="ghost" size="sm">
              <a href={`#${id}`}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </a>
            </Button>
          ))}
        </nav>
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
        {sections.map(({ id, label, icon: Icon, emptyText, buttonText }, index) => {
          const Heading = index === 0 ? "h1" : "h2";
          return (
            <section key={id} id={id} aria-labelledby={`${id}-title`}>
              <Card className="gap-0 p-5">
                <Heading id={`${id}-title`}>{label}</Heading>
                <EmptyState>
                  <Icon aria-hidden="true" className="empty-icon" />
                  <p>{emptyText}</p>
                  {/* Creation buttons intentionally have no handlers in this shell. */}
                  <Button type="button">
                    <Plus aria-hidden="true" />
                    {buttonText}
                  </Button>
                </EmptyState>
              </Card>
            </section>
          );
        })}
      </main>
    </div>
  );
}
