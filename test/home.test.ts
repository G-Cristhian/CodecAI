// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { S } from "../src/strings.js";
import { App } from "../ui/src/App";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

it("shows both home sections, empty states, and inert creation buttons", async () => {
  const user = userEvent.setup();
  const { container } = render(createElement(App));
  const nav = within(screen.getByRole("navigation"));
  expect(nav.getByRole("link", { name: S.nav.agentLibrary }).getAttribute("href")).toBe("#agent-library");
  expect(nav.getByRole("link", { name: S.nav.projects }).getAttribute("href")).toBe("#projects");

  const agents = within(screen.getByRole("region", { name: S.nav.agentLibrary }));
  const projects = within(screen.getByRole("region", { name: S.nav.projects }));
  expect(agents.getByRole("heading", { name: S.nav.agentLibrary })).toBeTruthy();
  expect(projects.getByRole("heading", { name: S.nav.projects })).toBeTruthy();
  expect(agents.getByText(S.home.noAgents)).toBeTruthy();
  expect(projects.getByText(S.home.noProjects)).toBeTruthy();

  const before = container.innerHTML;
  const address = location.href;
  await user.click(agents.getByRole("button", { name: S.home.newAgent }));
  await user.click(projects.getByRole("button", { name: S.home.newProject }));
  expect(container.innerHTML).toBe(before);
  expect(location.href).toBe(address);
});

it("renders all visible wording and accessible labels from strings.ts", () => {
  const wording = new Set<string>();
  function collect(value: unknown) {
    if (typeof value === "string") wording.add(value);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  }
  collect(S);
  const { container } = render(createElement(App));
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let text;
  while ((text = walker.nextNode())) {
    const value = text.textContent?.trim();
    if (value) expect(wording.has(value), value).toBe(true);
  }
  for (const element of container.querySelectorAll("[aria-label], [title], [alt], [placeholder]")) {
    for (const attribute of ["aria-label", "title", "alt", "placeholder"]) {
      const value = element.getAttribute(attribute);
      if (value) expect(wording.has(value), value).toBe(true);
    }
  }
});
