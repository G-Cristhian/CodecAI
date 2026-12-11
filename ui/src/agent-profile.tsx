import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { S } from "../../src/strings";
import type { SavedAgent } from "../../src/agents/agent.js";
import { HARNESS_BLOCKS, MEMORY_CATEGORIES, modelLabel } from "../../src/agents/agent-data.js";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { CheckRow, Hint } from "./shared";
import { agentPath } from "./lib/hash-router";

function ProfileCard({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  return <section aria-label={title} className={wide ? "profile-wide" : undefined}>
    <Card className="panel h-full"><h2>{title}</h2>{children}</Card>
  </section>;
}

function PromptPreview({ prompt }: { prompt: string }) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const element = text.current;
    if (!element) return;
    const measure = () => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight) || 24;
      setOverflows(element.scrollHeight > lineHeight * 6 + 1);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [prompt]);
  return <>
    <p id="agent-prompt" ref={text} className={`prompt-text${expanded ? "" : " line-clamp-6"}`}>{prompt || S.profile.emptyPrompt}</p>
    {overflows && <Button type="button" variant="outline" size="sm" className="self-start" aria-expanded={expanded}
      aria-controls="agent-prompt" onClick={() => setExpanded((value) => !value)}>{expanded ? S.profile.hidePrompt : S.profile.showPrompt}</Button>}
  </>;
}

export function AgentProfile({ agent, onDelete }: { agent: SavedAgent; onDelete: () => void }) {
  const { identity, tools } = agent;
  const permissions = S.profile.permissions;
  const prompt = HARNESS_BLOCKS.filter((key) => agent.harness[key].trim())
    .map((key) => `${S.harness.blocks[key]}\n${agent.harness[key]}`).join("\n\n");
  const toolRows = [
    { name: S.tools.names.github, permission: tools.github.enabled ? permissions[tools.github.permission] : permissions.off },
    { name: S.tools.names.canvas, permission: tools.canvas.enabled ? permissions.read : permissions.off },
    { name: S.tools.names.files, permission: tools.files.enabled ? permissions.write : permissions.off, detail: tools.files.directory },
    { name: S.tools.names.web, permission: tools.web.enabled ? permissions.read : permissions.off },
    { name: S.tools.names.terminal, permission: tools.terminal.permission === "none" ? permissions.off : permissions[tools.terminal.permission],
      detail: tools.terminal.permission === "allowed" ? tools.terminal.allowedCommands : undefined },
  ];
  return <div className="agent-profile">
    <nav aria-label={S.profile.breadcrumb} className="breadcrumb">
      <a href="#/agents">{S.profile.agents}</a><span aria-hidden="true">{S.profile.breadcrumbSeparator}</span><span>{identity.name}</span>
    </nav>
    <header className="page-head">
      <div className="profile-identity">
        <div className="profile-title"><span className="agent-dot" data-color={identity.color} aria-hidden="true" />
          <h1>{identity.name}</h1><Badge>{modelLabel(agent.backend)}</Badge></div>
        <p className="description">{identity.role || S.library.noRole}</p>
        <p className="hint">{S.profile.lastUpdated}{" "}<time dateTime={agent.updatedAt}>
          {new Date(agent.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
        </time></p>
        <p className="hint profile-path" aria-label={S.profile.folder}>{agent.folder}</p>
      </div>
      <div className="button-row">
        <Button asChild variant="outline"><a href={agentPath(agent.id, true)}>{S.profile.edit}</a></Button>
        <Button type="button" variant="destructive" onClick={onDelete}>{S.profile.delete}</Button>
      </div>
    </header>
    <div className="profile-grid">
      <ProfileCard title={S.builder.sections.harness}><PromptPreview prompt={prompt} /></ProfileCard>
      <ProfileCard title={S.builder.sections.memory}>
        <div className="toggle-list">{MEMORY_CATEGORIES.map((key) => <div key={key} className="profile-memory-row">
          <CheckRow label={S.memory.categories[key]} checked={agent.memory.categories[key]} disabled />
          <span className="hint">{agent.memory.categories[key] ? S.profile.on : S.profile.off}</span>
        </div>)}</div>
        {agent.memory.seed && <div><h3>{S.memory.seed}</h3><p className="profile-text">{agent.memory.seed}</p></div>}
      </ProfileCard>
      <ProfileCard title={S.builder.sections.skills}>
        {agent.skills.length ? <ul className="profile-tags">{agent.skills.map((skill) => <li key={skill}><Badge>{S.skills.names[skill]}</Badge></li>)}</ul>
          : <Hint>{S.skills.empty}</Hint>}
      </ProfileCard>
      <ProfileCard title={S.builder.sections.tools}>
        <ul className="profile-tools">{toolRows.map(({ name, permission, detail }) => <li key={name}>
          <div className="profile-tool-heading"><span>{name}</span><Badge>{permission}</Badge></div>
          {detail && <p className="hint profile-text">{detail}</p>}
        </li>)}</ul>
      </ProfileCard>
      <ProfileCard title={S.profile.assignedTo} wide><Hint>{S.profile.assignmentNote}</Hint></ProfileCard>
    </div>
  </div>;
}
