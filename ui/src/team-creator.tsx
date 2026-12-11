import { useEffect, useRef, useState } from "react";
import { S } from "../../src/strings";
import type { SavedAgent } from "../../src/agents/agent.js";
import { PROJECT_TYPE_IDS, isProjectType, type ProjectType } from "../../src/projects/project.js";
import { MAX_TEAM_MEMBERS, type TeamInput, type TeamMember } from "../../src/teams/team.js";
import { normalizeTeam } from "../../src/teams/team-validation.js";
import { StorageError } from "../../src/storage-result.js";
import { FormHeader } from "./builder/form-header";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { NEW_AGENT_ROUTE } from "./lib/hash-router";
import { Field, Hint, NativeSelect } from "./shared";

export function TeamCreator({ agents, onSave, onExit, onDirtyChange }: {
  agents: SavedAgent[];
  onSave: (input: TeamInput) => Promise<void>;
  onExit: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState<ProjectType | "">("");
  const [description, setDescription] = useState("");
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [selectedAgent, setSelectedAgent] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const typeInput = useRef<HTMLSelectElement>(null);
  const pending = useRef(false);
  const available = agents.filter((agent) => !members.some((member) => member.agentSlug === agent.id));

  useEffect(() => { onDirtyChange(!!name.trim() || !!description.trim() || members.length > 0); }, [name, description, members, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  function addMember() {
    if (members.length >= MAX_TEAM_MEMBERS || !available.some((agent) => agent.id === selectedAgent)) return;
    setMembers((current) => [...current, { agentSlug: selectedAgent, roleLabel: "" }]);
    setSelectedAgent("");
  }

  async function save() {
    if (pending.current) return;
    setAttempted(true);
    setError(null);
    if (!name.trim()) { nameInput.current?.focus(); return; }
    if (!type) { typeInput.current?.focus(); return; }
    if (members.some((member) => !member.roleLabel.trim())) return;
    pending.current = true;
    setSaving(true);
    try {
      await onSave(normalizeTeam({ name, type, description, members }));
      onExit();
    } catch (error) {
      if (error instanceof StorageError && error.code === "invalid") setError(S.teams.invalidError);
      else if (error instanceof StorageError && error.code === "storage") setError(S.teams.saveError);
      else {
        setError(S.common.error);
        console.error(error);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <form className="builder" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <FormHeader title={S.home.newTeam} description={S.teams.description} saveLabel={S.teams.save}
      saving={saving} error={error} onCancel={onExit} />
    <Card className="panel">
      <fieldset className="form" disabled={saving}>
        <Field label={S.teams.name} error={attempted && !name.trim() ? S.teams.nameError : null}>
          <Input ref={nameInput} value={name} onChange={(event) => setName(event.target.value)} required aria-required maxLength={200} />
        </Field>
        <Field label={S.teams.type} error={attempted && !type ? S.teams.typeError : null}>
          <NativeSelect ref={typeInput} value={type} required aria-required
            onChange={(event) => setType(isProjectType(event.target.value) ? event.target.value : "")}>
            <option value="">{S.teams.typePlaceholder}</option>
            {PROJECT_TYPE_IDS.map((id) => <option key={id} value={id}>{S.projects.types[id]}</option>)}
          </NativeSelect>
        </Field>
        <Field label={S.teams.notes}>
          <Textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={20_000} rows={4} />
        </Field>
      </fieldset>
    </Card>
    <Card className="panel">
      <fieldset className="form" disabled={saving}>
        <legend className="mb-3 text-lg font-semibold">{S.teams.members}</legend>
        {agents.length === 0 ? <Hint>{S.teams.noAgents} <a className="underline" href={NEW_AGENT_ROUTE}>{S.home.newAgent}</a></Hint> : <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <Field label={S.teams.agent}>
                <NativeSelect value={selectedAgent} onChange={(event) => setSelectedAgent(event.target.value)}
                  disabled={!available.length || members.length >= MAX_TEAM_MEMBERS}>
                  <option value="">{S.teams.agentPlaceholder}</option>
                  {available.map((agent) => <option key={agent.id} value={agent.id}>{agent.identity.name}</option>)}
                </NativeSelect>
              </Field>
            </div>
            <Button type="button" variant="outline" onClick={addMember} disabled={!selectedAgent || members.length >= MAX_TEAM_MEMBERS}>{S.teams.add}</Button>
          </div>
          {members.length >= MAX_TEAM_MEMBERS ? <Hint>{S.teams.memberLimit}</Hint> : !available.length && <Hint>{S.teams.allAdded}</Hint>}
        </>}
        {members.length > 0 && <ul className="library-list">
          {members.map((member) => <li key={member.agentSlug}>
            <Card className="library-card">
              <h3>{agents.find((agent) => agent.id === member.agentSlug)?.identity.name ?? member.agentSlug}</h3>
              <Field label={S.teams.roleLabel} error={attempted && !member.roleLabel.trim() ? S.teams.roleError : null}>
                <Input value={member.roleLabel} placeholder={S.teams.rolePlaceholder} required aria-required maxLength={100}
                  onChange={(event) => setMembers((current) => current.map((item) => item.agentSlug === member.agentSlug
                    ? { ...item, roleLabel: event.target.value } : item))} />
              </Field>
              <Button type="button" variant="outline" className="self-start"
                onClick={() => setMembers((current) => current.filter((item) => item.agentSlug !== member.agentSlug))}>{S.teams.remove}</Button>
            </Card>
          </li>)}
        </ul>}
      </fieldset>
    </Card>
  </form>;
}
