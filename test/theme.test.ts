// @vitest-environment jsdom
import { createElement } from "react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { S } from "../src/strings.js";
import { App } from "../ui/src/App";

const html = readFileSync(join(import.meta.dirname, "../ui/index.html"), "utf8");
const boot = html.match(/<script>(.*?)<\/script>/)![1];

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

it.each([
  [null, "light"],
  ["invalid", "light"],
  ["light", "light"],
  ["dark", "dark"],
  ["auto", null],
])("boots and renders saved theme %s as %s", (saved, expected) => {
  if (saved) localStorage.setItem("codecai-theme", saved);
  new Function(boot)();
  expect(document.documentElement.getAttribute("data-theme")).toBe(expected);
  render(createElement(App));
  expect(document.documentElement.getAttribute("data-theme")).toBe(expected);
});

it("keeps the theme boot before the renderer and permitted by the content policy", () => {
  expect(html.indexOf(boot)).toBeLessThan(html.indexOf("<body>"));
  const hash = createHash("sha256").update(boot).digest("base64");
  expect(html).toContain(`'sha256-${hash}'`);
});

it("switches themes, persists the choice, and clears the default", async () => {
  const user = userEvent.setup();
  render(createElement(App));
  for (const theme of ["dark", "auto", "light"] as const) {
    await user.click(screen.getByRole("button", { name: S.theme[theme] }));
    expect(document.documentElement.getAttribute("data-theme")).toBe(theme === "auto" ? null : theme);
    expect(localStorage.getItem("codecai-theme")).toBe(theme === "light" ? null : theme);
    expect(screen.getByRole("button", { name: S.theme[theme] }).getAttribute("aria-pressed")).toBe("true");
  }
});
