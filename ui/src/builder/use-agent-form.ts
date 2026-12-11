import { useEffect, useMemo, useRef, useState } from "react";
import { S } from "../../../src/strings";
import { agentDraft, createAgentDraft, type AgentDraft, type Harness } from "../../../src/agents/agent.js";
import { configToHarness, harnessToConfig } from "../../../src/agents/harness-config.js";
import { AgentStorageError } from "../../../src/agents/bridge.js";

export interface AgentFormActions {
  onSave: (agent: AgentDraft, apiKey?: string) => Promise<void>;
  onSaved: () => void;
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

export function useAgentForm({ initial, onSave, onSaved, onDirtyChange }: Omit<AgentFormActions, "onCancel"> & { initial?: AgentDraft }) {
  const [initialDraft] = useState(() => initial ? agentDraft(initial) : createAgentDraft());
  const [draft, setDraft] = useState(initialDraft);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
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
  function changeRaw(value: string) {
    setRawOverride(value);
    const result = configToHarness(value);
    setRawError(result.ok ? null : result.error);
    if (result.ok) patch("harness", result.harness);
  }
  async function save() {
    if (saving) return;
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
    setSaving(true);
    try {
      await onSave({ ...draft, identity: { ...draft.identity, name: draft.identity.name.trim(), role: draft.identity.role.trim() } }, apiKey || undefined);
      setApiKey("");
      onSaved();
    } catch (error) {
      if (error instanceof AgentStorageError && error.code === "storage") setSaveError(S.builder.saveError);
      else if (error instanceof AgentStorageError && error.code === "keychain") setSaveError(S.builder.keychainError);
      else {
        setSaveError(S.common.error);
        console.error(error);
      }
    } finally {
      setSaving(false);
    }
  }

  return {
    draft, setDraft, apiKey, setApiKey, saving, section, setSection,
    raw, rawMode, setRawMode, rawError, nameError, directoryError,
    saveError, attachInput, patch, changeHarness, changeRaw, save,
  };
}

export type AgentForm = ReturnType<typeof useAgentForm>;
