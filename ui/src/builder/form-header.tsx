import { S } from "../../../src/strings";
import { Button } from "../components/ui/button";
import { Hint } from "../shared";
import type { AgentForm } from "./use-agent-form";

export function FormHeader({ title, description, saveLabel, form, onExit }: {
  title: string; description: string; saveLabel: string; form: AgentForm; onExit: () => void;
}) {
  const error = form.saveError || form.rawError;
  return <header className="page-head">
    <div><h1>{title}</h1><p className="description">{description}</p></div>
    <div className="form-actions">
      <div className="button-row">
        <Button type="button" variant="outline" disabled={form.saving} onClick={onExit}>{S.builder.cancel}</Button>
        <Button type="button" disabled={form.saving} onClick={form.save}>{saveLabel}</Button>
      </div>
      {error && <Hint error>{error}</Hint>}
    </div>
  </header>;
}
