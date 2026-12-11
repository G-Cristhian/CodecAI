import { S } from "../../src/strings";
import type { SavedAgent } from "../../src/agents/agent.js";
import { AgentFormSection, EDIT_SECTIONS } from "./builder/agent-form-section";
import { useAgentForm, type AgentFormActions } from "./builder/use-agent-form";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Hint } from "./shared";

export function AgentEdit({ agent, onCancel, ...actions }: AgentFormActions & { agent: SavedAgent }) {
  const form = useAgentForm({ ...actions, initial: agent });
  return <div className="builder">
    <header className="page-head">
      <div><h1>{S.profile.edit}</h1><p className="description">{S.edit.description}</p></div>
      <div className="button-row">
        <Button type="button" variant="outline" disabled={form.saving} onClick={onCancel}>{S.builder.cancel}</Button>
        <Button type="button" disabled={form.saving} onClick={form.save}>{S.edit.save}</Button>
      </div>
    </header>
    {form.saveError && <Hint error>{form.saveError}</Hint>}
    <Card className="panel edit-sections">
      {EDIT_SECTIONS.map((id) => <section key={id} className="form" aria-labelledby={`edit-${id}`}>
        <h2 id={`edit-${id}`}>{S.builder.sections[id]}</h2>
        <AgentFormSection id={id} form={form} hasApiKey={agent.hasApiKey} />
      </section>)}
    </Card>
  </div>;
}
