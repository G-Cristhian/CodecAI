// @vitest-environment jsdom
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { S } from "../src/strings.js";
import { App } from "../ui/src/App";
import { installFakeBridge } from "./fake-bridge.js";

import { THEME_KEY } from "../ui/src/lib/storage-keys";

beforeEach(async () => { await installFakeBridge(); });

const html = readFileSync(join(import.meta.dirname, "../ui/index.html"), "utf8");
const boot = readFileSync(join(import.meta.dirname, "../ui/public/theme-boot.js"), "utf8");

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
  if (saved) localStorage.setItem(THEME_KEY, saved);
  new Function(boot)();
  expect(document.documentElement.getAttribute("data-theme")).toBe(expected);
  render(createElement(App));
  expect(document.documentElement.getAttribute("data-theme")).toBe(expected);
});

it("keeps the theme boot before the renderer and permitted by the content policy", () => {
  const script = '<script src="/theme-boot.js"></script>';
  expect(html).toContain(script);
  expect(html.indexOf(script)).toBeLessThan(html.indexOf("</head>"));
  expect(html).toContain("script-src 'self';");
  expect(boot).toContain(JSON.stringify(THEME_KEY));
});

it("switches themes, persists the choice, and clears the default", async () => {
  const user = userEvent.setup();
  render(createElement(App));
  for (const theme of ["dark", "auto", "light"] as const) {
    await user.click(screen.getByRole("radio", { name: S.theme[theme] }));
    expect(document.documentElement.getAttribute("data-theme")).toBe(theme === "auto" ? null : theme);
    expect(localStorage.getItem(THEME_KEY)).toBe(theme === "light" ? null : theme);
    expect(screen.getByRole("radio", { name: S.theme[theme] }).getAttribute("aria-checked")).toBe("true");
  }
});

it("keeps the current choice when the selected toggle is clicked again", async () => {
  const user = userEvent.setup();
  render(createElement(App));
  await user.click(screen.getByRole("radio", { name: S.theme.light }));
  expect(screen.getByRole("radio", { name: S.theme.light }).getAttribute("aria-checked")).toBe("true");
  expect(document.documentElement.getAttribute("data-theme")).toBe("light");
});

it("keeps each session choice when storage writes and removal throw", async () => {
  localStorage.setItem(THEME_KEY, "dark");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  const user = userEvent.setup();
  const { rerender } = render(createElement(App));
  for (const theme of ["auto", "light", "dark"] as const) {
    await user.click(screen.getByRole("radio", { name: S.theme[theme] }));
    rerender(createElement(App));
    expect(document.documentElement.getAttribute("data-theme")).toBe(theme === "auto" ? null : theme);
    expect(screen.getByRole("radio", { name: S.theme[theme] }).getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
  }
});

it("boots and renders light when storage reads throw", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  new Function(boot)();
  expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  render(createElement(App));
  expect(document.documentElement.getAttribute("data-theme")).toBe("light");
});
