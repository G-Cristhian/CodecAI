import { useRef, useState } from "react";
import { StorageError } from "../../../src/storage-result.js";
import { S } from "../../../src/strings.js";

export function useFormSubmit(onSave: () => Promise<void>, messages: { invalid: string; storage: string }) {
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave();
    } catch (error) {
      if (error instanceof StorageError && (error.code === "invalid" || error.code === "storage")) {
        setError(messages[error.code]);
      } else {
        setError(S.common.error);
        console.error(error);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { submit, saving, error, setError };
}
