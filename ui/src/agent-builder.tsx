import { useState } from "react";
import { Brain, Braces, FlaskConical, ListChecks, Plug, User, Wrench } from "lucide-react";
import { S } from "../../src/strings";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { Field, Hint } from "./shared";
import type { Harness } from "../../src/agents/agent.js";
import { harnessToConfig } from "../../src/agents/harness-config.js";

import { AgentFormSection, EDIT_SECTIONS } from "./builder/agent-form-section";
import { useAgentForm, type AgentFormActions } from "./builder/use-agent-form";

const SECTIONS = [
  { id: "identity", icon: User }, { id: "backend", icon: Plug },
  { id: "harness", icon: Braces }, { id: "skills", icon: ListChecks },
  { id: "memory", icon: Brain }, { id: "tools", icon: Wrench }, { id: "preview", icon: FlaskConical },
] as const;

export function AgentBuilder({ onSave, onSaved, onCancel, onDirtyChange }: AgentFormActions) {
  const form = useAgentForm({ onSave, onSaved, onDirtyChange });
  const { draft, saving, section, setSection, rawError, saveError, save } = form;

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
          {EDIT_SECTIONS.map((id) => <TabsContent key={id} value={id} className="form">
            <h2>{S.builder.sections[id]}</h2>
            <AgentFormSection id={id} form={form} />
          </TabsContent>)}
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
