import { useEffect, useRef, useState } from "react";
import { RadioGroup } from "radix-ui";
import { S } from "../../src/strings";
import { StorageError } from "../../src/storage-result.js";
import { isProjectType, projectFields, PROJECT_TYPE_IDS, WRITING_TYPES, type ProjectFieldKey, type ProjectInput, type ProjectType } from "../../src/projects/project.js";
import { normalizeProject } from "../../src/projects/project-validation.js";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { Field, Hint, NativeSelect } from "./shared";

export function ProjectCreator({ onSave, onExit, onDirtyChange }: {
  onSave: (input: ProjectInput) => Promise<void>;
  onExit: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [type, setType] = useState<ProjectType | null>(null);
  const [values, setValues] = useState<Partial<Record<ProjectFieldKey, string>>>({});
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const nameError = attempted && !values.name?.trim();

  useEffect(() => { onDirtyChange(type !== null); }, [type, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  async function save() {
    if (!type || pending.current) return;
    setAttempted(true);
    setError(null);
    if (!values.name?.trim()) {
      nameInput.current?.focus();
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      await onSave(normalizeProject({ ...values, type }));
      onExit();
    } catch (error) {
      setError(error instanceof StorageError && error.code === "invalid" ? S.projects.invalidError : S.projects.saveError);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <form className="builder" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <header className="page-head">
      <div><h1>{S.home.newProject}</h1><p className="description">{S.projects.description}</p></div>
      <div className="form-actions">
        <div className="button-row">
          <Button type="button" variant="outline" disabled={saving} onClick={onExit}>{S.projects.cancel}</Button>
          {type && <Button type="submit" disabled={saving}>{S.projects.save}</Button>}
        </div>
        {error && <Hint error>{error}</Hint>}
      </div>
    </header>
    <Card className="panel">
      <h2>{S.projects.type}</h2>
      <RadioGroup.Root className="segmented-switch flex-wrap" aria-label={S.projects.type} value={type ?? ""}
        disabled={saving} onValueChange={(value) => {
          if (isProjectType(value)) { setType(value); setError(null); }
        }}>
        {PROJECT_TYPE_IDS.map((id) => <RadioGroup.Item key={id} value={id}>{S.projects.types[id]}</RadioGroup.Item>)}
      </RadioGroup.Root>
      {type && <fieldset className="form min-w-0" disabled={saving}>
        {projectFields(type).map((field) => {
          const props = {
            value: values[field.key] ?? "",
            onChange: (event: { target: { value: string } }) => setValues((current) => ({ ...current, [field.key]: event.target.value })),
          };
          return <Field key={field.key} label={field.label} error={field.key === "name" && nameError ? S.projects.nameError : null}>
            {field.kind === "multiline" ? <Textarea {...props} maxLength={field.maxLength} rows={4} />
              : field.kind === "select" ? <NativeSelect {...props}>
                <option value="">{S.projects.optional}</option>
                {WRITING_TYPES.map((value) => <option key={value} value={value}>{S.projects.writingTypes[value]}</option>)}
              </NativeSelect>
                : <Input {...props} type={field.kind} maxLength={field.maxLength}
                  ref={field.key === "name" ? nameInput : undefined} aria-required={field.key === "name" || undefined} />}
          </Field>;
        })}
      </fieldset>}
    </Card>
  </form>;
}
