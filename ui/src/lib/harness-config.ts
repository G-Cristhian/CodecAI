import { S } from "../../../src/strings";
import { HARNESS_BLOCKS } from "./agent-data";
import type { Harness } from "./agent";

// Escape structural headings and backslashes so plain-text blocks round-trip.
export function harnessToConfig(harness: Harness): string {
  return HARNESS_BLOCKS.map((key) =>
    `## ${S.harness.blocks[key]}\n${harness[key].replace(/^(\\|##)/gm, "\\$1")}`,
  ).join("\n\n");
}

export type ConfigResult = { ok: true; harness: Harness } | { ok: false; error: string };

export function configToHarness(config: string): ConfigResult {
  const headings = [...config.matchAll(/^##[^\n]*(?:\n|$)/gm)];
  const invalid: ConfigResult = { ok: false, error: S.harness.rawError };
  if (headings.length !== HARNESS_BLOCKS.length || headings[0].index !== 0) return invalid;

  const harness: Partial<Harness> = {};
  for (const [index, heading] of headings.entries()) {
    const title = heading[0].replace(/\r?\n$/, "");
    const key = HARNESS_BLOCKS.find((key) => title === `## ${S.harness.blocks[key]}`);
    if (!key || key in harness) return invalid;
    const next = headings[index + 1];
    let body = config.slice(heading.index + heading[0].length, next?.index);
    // Two line endings separate generated blocks; all other whitespace belongs to the body.
    if (next) {
      const newline = heading[0].endsWith("\r\n") ? "\r\n" : "\n";
      if (body.endsWith(newline + newline)) body = body.slice(0, -2 * newline.length);
      else if (body.endsWith(newline)) body = body.slice(0, -newline.length);
    }
    harness[key] = body.replace(/^\\(?=\\|##)/gm, "");
  }
  return { ok: true, harness: harness as Harness };
}
