import { useEffect, useRef, useState } from "react";
import { Brain, Braces, FlaskConical, ListChecks, Plug, User, Wrench } from "lucide-react";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { Field, NativeSelect, Toggle } from "./builder/controls";
import { HarnessEditor } from "./builder/harness-editor";
import { SkillsEditor } from "./builder/skills-editor";
import { ToolsEditor } from "./builder/tools-editor";
import { AGENT_COLORS, BACKENDS, MEMORY_CATEGORIES, type BackendId } from "./lib/agent-data";
import { createAgentDraft, type Agent, type Harness } from "./lib/agent";
import { configToHarness, harnessToConfig } from "./lib/harness-config";

const SECTIONS = [
  { id: "identity", icon: User }, { id: "backend", icon: Plug },
  { id: "harness", icon: Braces }, { id: "skills", icon: ListChecks },
  { id: "memory", icon: Brain }, { id: "tools", icon: Wrench }, { id: "preview", icon: FlaskConical },
] as const;
type Section = typeof SECTIONS[number]["id"];

export function AgentBuilder({ onSave, onCancel }: { onSave: (agent: Agent) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(createAgentDraft);
  const [section, setSection] = useState<Section>("identity");
  const [raw, setRaw] = useState(() => harnessToConfig(draft.harness));
  const [rawMode, setRawMode] = useState(false);
  const parsed = configToHarness(raw);
  const rawError = parsed.ok ? null : parsed.error;
  const [nameError, setNameError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState<{ prompt: string; config: string } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (nameError && section === "identity") nameInput.current?.focus();
  }, [nameError, section]);

  function changeHarness(harness: Harness) {
    setDraft({ ...draft, harness });
    setRaw(harnessToConfig(harness));
  }
  function save() {
    if (!draft.identity.name.trim()) {
      setNameError(true);
      setSection("identity");
      nameInput.current?.focus();
      return;
    }
    if (rawError) {
      setSection("harness");
      setRawMode(true);
      return;
    }
    try {
      onSave({ ...draft, identity: { ...draft.identity, name: draft.identity.name.trim(), role: draft.identity.role.trim() }, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
    } catch {
      setSaveError(true);
    }
  }

  return (
    <div className="builder">
      <header className="page-head">
        <div><h1>{S.builder.title}</h1><p className="description">{S.builder.description}</p></div>
        <div className="button-row">
          <Button type="button" variant="outline" onClick={onCancel}>{S.builder.cancel}</Button>
          <Button type="button" onClick={save}>{S.builder.save}</Button>
        </div>
      </header>
      {saveError && <p role="alert" className="error">{S.builder.saveError}</p>}
      <div className="builder-layout">
        <nav className="builder-nav" aria-label={S.builder.navigation}>
          {SECTIONS.map(({ id, icon: Icon }) => (
            <Button key={id} type="button" variant="ghost" aria-current={section === id ? "page" : undefined}
              aria-controls="builder-section" onClick={() => setSection(id)}>
              <Icon aria-hidden="true" />{S.builder.sections[id]}
            </Button>
          ))}
        </nav>
        <Card className="panel">
          <section id="builder-section" aria-labelledby="builder-section-title" className="form">
            <h2 id="builder-section-title">{S.builder.sections[section]}</h2>
            {section === "identity" && <>
              <p className="hint">{S.identity.hint}</p>
              <Field id="agent-name" label={S.identity.name}>
                <Input ref={nameInput} id="agent-name" value={draft.identity.name} required autoFocus
                  placeholder={S.identity.namePlaceholder} aria-invalid={nameError} aria-describedby={nameError ? "agent-name-error" : undefined}
                  onChange={(event) => { setDraft({ ...draft, identity: { ...draft.identity, name: event.target.value } }); if (event.target.value.trim()) setNameError(false); }} />
                {nameError && <p id="agent-name-error" role="alert" className="error">{S.identity.nameError}</p>}
              </Field>
              <Field id="agent-role" label={S.identity.role}>
                <Input id="agent-role" value={draft.identity.role} placeholder={S.identity.rolePlaceholder}
                  onChange={(event) => setDraft({ ...draft, identity: { ...draft.identity, role: event.target.value } })} />
              </Field>
              <fieldset className="field">
                <legend>{S.identity.color}</legend>
                <div className="button-row">
                  {AGENT_COLORS.map((color) => <label key={color} className="color-choice" data-color={color}>
                    <input type="radio" name="agent-color" value={color} checked={draft.identity.color === color}
                      onChange={() => setDraft({ ...draft, identity: { ...draft.identity, color } })} />
                    {S.identity.colors[color]}
                  </label>)}
                </div>
              </fieldset>
            </>}
            {section === "backend" && <>
              <p className="hint">{S.backend.hint}</p>
              <Field id="agent-backend" label={S.backend.picker}>
                <NativeSelect id="agent-backend" value={draft.backend.id} onChange={(event) => {
                  const id = event.target.value as BackendId;
                  setDraft({ ...draft, backend: { id, model: BACKENDS[id].models[0].id } });
                }}>
                  {Object.entries(BACKENDS).map(([id, backend]) => <option key={id} value={id}>{backend.label}</option>)}
                </NativeSelect>
              </Field>
              <Field id="agent-model" label={S.backend.model}>
                <NativeSelect id="agent-model" value={draft.backend.model} onChange={(event) => setDraft({ ...draft, backend: { ...draft.backend, model: event.target.value } })}>
                  {BACKENDS[draft.backend.id].models.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
                </NativeSelect>
              </Field>
            </>}
            {section === "harness" && <HarnessEditor harness={draft.harness} onHarnessChange={changeHarness}
              raw={raw} rawMode={rawMode} onRawModeChange={setRawMode} error={rawError} onRawChange={(value) => {
                setRaw(value);
                const result = configToHarness(value);
                if (result.ok) setDraft({ ...draft, harness: result.harness });
              }} />}
            {section === "skills" && <SkillsEditor skills={draft.skills} onChange={(skills) => setDraft({ ...draft, skills })} />}
            {section === "memory" && <>
              <p className="hint">{S.memory.hint}</p>
              <div className="toggle-list">
                {MEMORY_CATEGORIES.map((key) => <Toggle key={key} label={S.memory.categories[key]} checked={draft.memory.categories[key]}
                  onChange={(checked) => setDraft({ ...draft, memory: { ...draft.memory, categories: { ...draft.memory.categories, [key]: checked } } })} />)}
              </div>
              <Field id="memory-seed" label={S.memory.seed}>
                <Textarea id="memory-seed" rows={6} value={draft.memory.seed} placeholder={S.memory.seedPlaceholder}
                  onChange={(event) => setDraft({ ...draft, memory: { ...draft.memory, seed: event.target.value } })} />
              </Field>
            </>}
            {section === "tools" && <ToolsEditor tools={draft.tools} onChange={(tools) => setDraft({ ...draft, tools })} />}
            {section === "preview" && <>
              <p className="hint">{S.preview.hint}</p>
              {rawError && <p role="alert" className="error">{S.preview.invalid}</p>}
              <form className="form" onSubmit={(event) => {
                event.preventDefault();
                if (prompt.trim() && !rawError) setResponse({ prompt, config: harnessToConfig(draft.harness) });
              }}>
                <Field id="preview-prompt" label={S.preview.prompt}>
                  <Input id="preview-prompt" value={prompt} placeholder={S.preview.placeholder} onChange={(event) => setPrompt(event.target.value)} />
                </Field>
                <div><Button type="submit" disabled={!prompt.trim() || !!rawError}>{S.preview.send}</Button></div>
              </form>
              <div className="preview-response" role="status" aria-label={S.preview.response}>
                <h3>{S.preview.response}</h3>
                {response ? <>
                  <h4>{S.preview.promptHeading}</h4><pre>{response.prompt}</pre>
                  <h4>{S.preview.harnessHeading}</h4><pre>{response.config}</pre>
                </> : <p className="hint">{S.preview.empty}</p>}
              </div>
            </>}
          </section>
        </Card>
      </div>
    </div>
  );
}
