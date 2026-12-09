import { useEffect, useMemo, useRef, useState } from "react";
import { Brain, Braces, FlaskConical, ListChecks, Plug, User, Wrench } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { CheckRow, Field, Hint, NativeSelect } from "./shared";
import { HarnessEditor } from "./builder/harness-editor";
import { SkillsEditor } from "./builder/skills-editor";
import { ToolsEditor } from "./builder/tools-editor";
import { AGENT_COLORS, BACKENDS, MEMORY_CATEGORIES, type BackendId } from "../../src/agents/agent-data.js";
import { createAgentDraft, type AgentDraft, type Harness } from "../../src/agents/agent.js";
import { configToHarness, harnessToConfig } from "../../src/agents/harness-config.js";
import { AgentStorageError } from "./lib/agent-store";

const SECTIONS = [
  { id: "identity", icon: User }, { id: "backend", icon: Plug },
  { id: "harness", icon: Braces }, { id: "skills", icon: ListChecks },
  { id: "memory", icon: Brain }, { id: "tools", icon: Wrench }, { id: "preview", icon: FlaskConical },
] as const;

export function AgentBuilder({ onSave, onSaved, onCancel, onDirtyChange }: {
  onSave: (agent: AgentDraft, apiKey?: string) => Promise<void>;
  onSaved: () => void;
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [initialDraft] = useState(createAgentDraft);
  const [draft, setDraft] = useState(initialDraft);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const initialRaw = useMemo(() => harnessToConfig(initialDraft.harness), [initialDraft]);
  const [section, setSection] = useState("identity");
  const [rawOverride, setRawOverride] = useState<string | null>(null);
  const [rawMode, setRawMode] = useState(false);
  const raw = useMemo(() => rawMode ? rawOverride ?? harnessToConfig(draft.harness) : "", [rawMode, rawOverride, draft.harness]);
  const [rawError, setRawError] = useState<string | null>(null);
  const [saveAttempted, setSaveAttempted] = useState(false);
  const nameError = saveAttempted && !draft.identity.name.trim();
  const directoryError = saveAttempted && draft.tools.files.enabled && !draft.tools.files.directory.trim();
  const [saveError, setSaveError] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const directoryInput = useRef<HTMLInputElement>(null);
  const focusTarget = useRef<"name" | "directory" | null>("name");

  function attachInput(target: "name" | "directory", input: HTMLInputElement | null) {
    const ref = target === "name" ? nameInput : directoryInput;
    ref.current = input;
    if (input && focusTarget.current === target) {
      input.focus();
      focusTarget.current = null;
    }
  }
  function focusField(target: "name" | "directory") {
    focusTarget.current = target;
    attachInput(target, target === "name" ? nameInput.current : directoryInput.current);
  }

  useEffect(() => {
    onDirtyChange(JSON.stringify(draft) !== JSON.stringify(initialDraft)
      || apiKey.length > 0 || (rawOverride !== null && rawOverride !== initialRaw));
  }, [draft, initialDraft, initialRaw, rawOverride, apiKey, onDirtyChange]);

  function patch<K extends Exclude<keyof AgentDraft, "skills">>(section: K, partial: Partial<AgentDraft[K]>) {
    setDraft((current) => ({ ...current, [section]: { ...current[section], ...partial } }));
  }
  function changeHarness(harness: Harness) {
    patch("harness", harness);
    setRawOverride(null);
    setRawError(null);
  }
  async function save() {
    if (savePending.current) return;
    setSaveAttempted(true);
    setSaveError(null);
    if (!draft.identity.name.trim()) {
      setSection("identity");
      focusField("name");
      return;
    }
    if (rawError) {
      setSection("harness");
      setRawMode(true);
      return;
    }
    if (draft.tools.files.enabled && !draft.tools.files.directory.trim()) {
      setSection("tools");
      focusField("directory");
      return;
    }
    savePending.current = true;
    setSaving(true);
    try {
      await onSave({ ...draft, identity: { ...draft.identity, name: draft.identity.name.trim(), role: draft.identity.role.trim() } }, apiKey || undefined);
      if (!mounted.current) return;
      setApiKey("");
      onSaved();
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof AgentStorageError && error.code === "storage") setSaveError(S.builder.saveError);
      else if (error instanceof AgentStorageError && error.code === "keychain") setSaveError(S.builder.keychainError);
      else {
        setSaveError(S.common.error);
        console.error(error);
      }
    } finally {
      savePending.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <div className="builder">
      <header className="page-head">
        <div><h1>{S.builder.title}</h1><p className="description">{S.builder.description}</p></div>
        <div className="button-row">
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>{S.builder.cancel}</Button>
          <Button type="button" disabled={saving} onClick={save}>{S.builder.save}</Button>
        </div>
      </header>
      {saveError && <Hint error>{saveError}</Hint>}
      <Tabs orientation="vertical" value={section} onValueChange={setSection} className="builder-layout">
        <TabsList aria-label={S.builder.navigation} className="sticky top-[calc(var(--topbar-h)+24px)] w-full self-start gap-2">
          {SECTIONS.map(({ id, icon: Icon }) => <TabsTrigger key={id} value={id} className="gap-2 p-2">
            <Icon aria-hidden="true" />{S.builder.sections[id]}
          </TabsTrigger>)}
        </TabsList>
        <Card className="panel">
          <TabsContent value="identity" className="form">
            <h2>{S.builder.sections.identity}</h2>
            <Hint>{S.identity.hint}</Hint>
            <Field label={S.identity.name} error={nameError ? S.identity.nameError : null}>
              <Input ref={(input) => attachInput("name", input)} value={draft.identity.name} required placeholder={S.identity.namePlaceholder}
                onChange={(event) => patch("identity", { name: event.target.value })} />
            </Field>
            <Field label={S.identity.role}>
              <Input value={draft.identity.role} placeholder={S.identity.rolePlaceholder}
                onChange={(event) => patch("identity", { role: event.target.value })} />
            </Field>
            <ToggleGroup.Root type="single" value={draft.identity.color} aria-label={S.identity.color} className="segmented-switch self-start"
              onValueChange={(value) => { if (AGENT_COLORS.includes(value as typeof draft.identity.color)) patch("identity", { color: value as typeof draft.identity.color }); }}>
              {AGENT_COLORS.map((color) => <ToggleGroup.Item key={color} value={color} data-color={color}>
                {S.identity.colors[color]}
              </ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </TabsContent>
          <TabsContent value="backend" className="form">
            <h2>{S.builder.sections.backend}</h2>
            <Hint>{S.backend.hint}</Hint>
            <Field label={S.backend.picker}>
              <NativeSelect value={draft.backend.id} onChange={(event) => {
                const id = event.target.value as BackendId;
                patch("backend", { id, model: BACKENDS[id].models[0].id });
              }}>
                {Object.entries(BACKENDS).map(([id, backend]) => <option key={id} value={id}>{backend.label}</option>)}
              </NativeSelect>
            </Field>
            <Field label={S.backend.model}>
              <NativeSelect value={draft.backend.model} onChange={(event) => patch("backend", { model: event.target.value })}>
                {BACKENDS[draft.backend.id].models.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
              </NativeSelect>
            </Field>
            <Field label={S.backend.apiKey} hint={S.backend.apiKeyHint}>
              <Input type="password" autoComplete="off" value={apiKey} onChange={(event) => setApiKey(event.target.value)} />
            </Field>
          </TabsContent>
          <TabsContent value="harness" className="form">
            <h2>{S.builder.sections.harness}</h2>
            <HarnessEditor harness={draft.harness} onHarnessChange={changeHarness}
              raw={raw} rawMode={rawMode} onRawModeChange={setRawMode} error={rawError} onRawChange={(value) => {
                setRawOverride(value);
                const result = configToHarness(value);
                setRawError(result.ok ? null : result.error);
                if (result.ok) patch("harness", result.harness);
              }} />
          </TabsContent>
          <TabsContent value="skills" className="form">
            <h2>{S.builder.sections.skills}</h2>
            <SkillsEditor skills={draft.skills} onChange={(skills) => setDraft((current) => ({ ...current, skills }))} />
          </TabsContent>
          <TabsContent value="memory" className="form">
            <h2>{S.builder.sections.memory}</h2>
            <Hint>{S.memory.hint}</Hint>
            <div className="toggle-list">
              {MEMORY_CATEGORIES.map((key) => <CheckRow key={key} label={S.memory.categories[key]} checked={draft.memory.categories[key]}
                onCheckedChange={(checked) => patch("memory", { categories: { ...draft.memory.categories, [key]: checked } })} />)}
            </div>
            <Field label={S.memory.seed}>
              <Textarea rows={6} value={draft.memory.seed} placeholder={S.memory.seedPlaceholder}
                onChange={(event) => patch("memory", { seed: event.target.value })} />
            </Field>
          </TabsContent>
          <TabsContent value="tools" className="form">
            <h2>{S.builder.sections.tools}</h2>
            <ToolsEditor tools={draft.tools} onChange={(tools) => patch("tools", tools)} directoryError={directoryError} directoryRef={(input) => attachInput("directory", input)} />
          </TabsContent>
          <TabsContent value="preview" forceMount hidden={section !== "preview"} className="form">
            <h2>{S.builder.sections.preview}</h2>
            <PreviewPanel harness={draft.harness} invalid={!!rawError} />
          </TabsContent>
        </Card>
      </Tabs>
    </div>
  );
}

function PreviewPanel({ harness, invalid }: { harness: Harness; invalid: boolean }) {
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState<{ prompt: string; config: string } | null>(null);
  return <>
    <Hint>{S.preview.hint}</Hint>
    {invalid && <Hint error>{S.preview.invalid}</Hint>}
    <form className="form" onSubmit={(event) => {
      event.preventDefault();
      if (prompt.trim() && !invalid) setResponse({ prompt, config: harnessToConfig(harness) });
    }}>
      <Field label={S.preview.prompt}>
        <Input value={prompt} placeholder={S.preview.placeholder} onChange={(event) => setPrompt(event.target.value)} />
      </Field>
      <div><Button type="submit" disabled={!prompt.trim() || invalid}>{S.preview.send}</Button></div>
    </form>
    <div className="preview-response" role="status" aria-label={S.preview.response}>
      <h3>{S.preview.response}</h3>
      {response ? <>
        <h4>{S.preview.promptHeading}</h4><pre>{response.prompt}</pre>
        <h4>{S.preview.harnessHeading}</h4><pre>{response.config}</pre>
      </> : <Hint>{S.preview.empty}</Hint>}
    </div>
  </>;
}
