import { S } from "../../../src/strings";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import type { Agent } from "../lib/agent";
import { Field, NativeSelect, Toggle } from "./controls";

export function ToolsEditor({ tools, onChange }: { tools: Agent["tools"]; onChange: (tools: Agent["tools"]) => void }) {
  function update<K extends keyof Agent["tools"]>(key: K, patch: Partial<Agent["tools"][K]>) {
    onChange({ ...tools, [key]: { ...tools[key], ...patch } });
  }
  return (
    <div className="form">
      <p className="hint">{S.tools.hint}</p>
      {(Object.keys(tools) as (keyof typeof tools)[]).map((key) => (
        <div key={key} className="tool-row">
          <Toggle label={S.tools.names[key]} checked={tools[key].enabled} onChange={(enabled) => update(key, { enabled })} />
          {key === "github" && <Field id="github-permission" label={S.tools.githubPermission}>
            <NativeSelect id="github-permission" disabled={!tools.github.enabled} value={tools.github.permission}
              onChange={(event) => update("github", { permission: event.target.value as "read" | "write" })}>
              {(["read", "write"] as const).map((value) => <option key={value} value={value}>{S.tools.permissions[value]}</option>)}
            </NativeSelect>
          </Field>}
          {key === "canvas" && <Field id="canvas-permission" label={S.tools.canvasPermission}>
            <NativeSelect id="canvas-permission" disabled={!tools.canvas.enabled} value="read" onChange={() => {}}>
              <option value="read">{S.tools.permissions.read}</option>
            </NativeSelect>
          </Field>}
          {key === "files" && <Field id="tool-directory" label={S.tools.directory}>
            <Input id="tool-directory" disabled={!tools.files.enabled} value={tools.files.directory} placeholder={S.tools.directoryPlaceholder}
              onChange={(event) => update("files", { directory: event.target.value })} />
          </Field>}
          {key === "terminal" && <>
            <Field id="terminal-permission" label={S.tools.terminalPermission}>
              <NativeSelect id="terminal-permission" disabled={!tools.terminal.enabled} value={tools.terminal.permission}
                onChange={(event) => update("terminal", { permission: event.target.value as "allowed" | "full" | "none" })}>
                {(["allowed", "full", "none"] as const).map((value) => <option key={value} value={value}>{S.tools.permissions[value]}</option>)}
              </NativeSelect>
            </Field>
            {tools.terminal.permission === "allowed" && <Field id="allowed-commands" label={S.tools.allowedCommands}>
              <Textarea id="allowed-commands" rows={3} disabled={!tools.terminal.enabled} value={tools.terminal.allowedCommands} placeholder={S.tools.commandsPlaceholder}
                onChange={(event) => update("terminal", { allowedCommands: event.target.value })} />
            </Field>}
          </>}
        </div>
      ))}
    </div>
  );
}
