import { expect, it } from "vitest";
import { S } from "../src/strings";
import { configToHarness, harnessToConfig } from "../ui/src/lib/harness-config";
import { HARNESS_BLOCKS } from "../ui/src/lib/agent-data";

it.each([
  S.harness.templateText.blank,
  S.harness.templateText.coding,
  S.harness.templateText.study,
  { does: "  Keep spaces.  \n\n", always: "\n\nCheck this.\n", never: "\tSkip nothing.\t\r", communicates: "Use 日本語.\r\n\n" },
  { does: "## What it must never do\n## Extra heading\n### Smaller heading", always: "\\Keep this.\n\\## Escaped heading", never: "\\\\Double slash", communicates: "" },
])("round-trips each plain-text block exactly: %j", (harness) => {
  const config = harnessToConfig(harness);
  expect(configToHarness(config)).toEqual({ ok: true, harness });
  expect([...config.matchAll(/^## /gm)]).toHaveLength(4);
  const result = configToHarness(config);
  if (result.ok) expect(harnessToConfig(result.harness)).toBe(config);
});

it("generates Markdown with the four original headings and block text", () => {
  expect(harnessToConfig(S.harness.templateText.coding)).toBe(HARNESS_BLOCKS.map((key) =>
    `## ${S.harness.blocks[key]}\n${S.harness.templateText.coding[key]}`,
  ).join("\n\n"));
});

it.each(HARNESS_BLOCKS)("rejects a missing, renamed, or duplicated %s heading", (key) => {
  const config = harnessToConfig(S.harness.templateText.coding);
  const heading = `## ${S.harness.blocks[key]}`;
  for (const invalid of [config.replace(heading, ""), config.replace(heading, "## Renamed"), config + `\n\n${heading}\nDuplicate.`]) {
    expect(configToHarness(invalid)).toEqual({ ok: false, error: S.harness.rawError });
  }
});

it.each(["", "plain text", "## Unexpected\nText."])("rejects an invalid config: %s", (config) => {
  expect(configToHarness(config).ok).toBe(false);
});

it("accepts reordered headings and Windows line endings", () => {
  const harness = S.harness.templateText.study;
  const config = [...HARNESS_BLOCKS].reverse().map((key) => `## ${S.harness.blocks[key]}\r\n${harness[key]}`).join("\r\n\r\n");
  expect(configToHarness(config)).toEqual({ ok: true, harness });
});

it("does not silently discard text before the first heading", () => {
  expect(configToHarness("Keep this.\n" + harnessToConfig(S.harness.templateText.blank)).ok).toBe(false);
});
