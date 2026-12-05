// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { S } from "../src/strings.js";
import { App } from "../ui/src/App";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

it("shows both home sections and opens New Agent while New Project remains a placeholder", async () => {
  const user = userEvent.setup();
  render(createElement(App));
  const nav = within(screen.getByRole("navigation"));
  expect(nav.getByRole("link", { name: S.nav.agentLibrary }).getAttribute("href")).toBe("#agent-library");
  expect(nav.getByRole("link", { name: S.nav.projects }).getAttribute("href")).toBe("#projects");

  const agents = within(screen.getByRole("region", { name: S.nav.agentLibrary }));
  const projects = within(screen.getByRole("region", { name: S.nav.projects }));
  expect(agents.getByRole("heading", { name: S.nav.agentLibrary })).toBeTruthy();
  expect(projects.getByRole("heading", { name: S.nav.projects })).toBeTruthy();
  expect(agents.getByText(S.home.noAgents)).toBeTruthy();
  expect(projects.getByText(S.home.noProjects)).toBeTruthy();

  const address = location.href;
  await user.click(projects.getByRole("button", { name: S.home.newProject }));
  await user.click(agents.getByRole("button", { name: S.home.newAgent }));
  expect(screen.getByRole("heading", { name: S.builder.title })).toBeTruthy();
  expect(location.href).toBe(address);
});

it("renders home and builder wording, labels, placeholders, and errors from strings.ts", async () => {
  const wording = new Set<string>();
  function collect(value: unknown) {
    if (typeof value === "string") wording.add(value);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  }
  collect(S);
  function checkWording() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let text;
    while ((text = walker.nextNode())) {
      // User-editable values are content, including the generated Markdown config.
      if (text.parentElement?.tagName === "TEXTAREA") continue;
      const value = text.textContent?.trim();
      if (value) expect(wording.has(value), value).toBe(true);
    }
    for (const element of document.body.querySelectorAll("[aria-label], [title], [alt], [placeholder]")) {
      for (const attribute of ["aria-label", "title", "alt", "placeholder"]) {
        const value = element.getAttribute(attribute);
        if (value) expect(wording.has(value), value).toBe(true);
      }
    }
  }
  const user = userEvent.setup();
  render(createElement(App));
  checkWording();
  await user.click(screen.getByRole("button", { name: S.home.newAgent }));
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  checkWording();
  const nav = within(screen.getByRole("navigation", { name: S.builder.navigation }));
  for (const label of Object.values(S.builder.sections)) {
    await user.click(nav.getByRole("button", { name: label }));
    checkWording();
  }
  await user.click(nav.getByRole("button", { name: S.builder.sections.backend }));
  for (const backend of Object.keys(S.backend.names)) {
    await user.selectOptions(screen.getByRole("combobox", { name: S.backend.picker }), backend);
    checkWording();
  }
  await user.click(nav.getByRole("button", { name: S.builder.sections.skills }));
  for (const name of Object.values(S.skills.names)) {
    const row = screen.getByText(name).closest("li")!;
    await user.click(within(row).getByRole("button", { name: S.skills.add }));
    checkWording();
  }
  await user.click(nav.getByRole("button", { name: S.builder.sections.tools }));
  await user.click(screen.getByRole("switch", { name: S.tools.names.terminal }));
  await user.selectOptions(screen.getByRole("combobox", { name: S.tools.terminalPermission }), "allowed");
  checkWording();
  await user.click(nav.getByRole("button", { name: S.builder.sections.harness }));
  await user.click(screen.getByRole("button", { name: S.harness.templates.coding }));
  await user.click(screen.getByRole("button", { name: S.harness.templates.study }));
  checkWording();
  await user.click(screen.getByRole("button", { name: S.harness.replace }));
  checkWording();
  await user.click(screen.getByRole("switch", { name: S.harness.raw }));
  checkWording();
  fireEvent.change(screen.getByRole("textbox", { name: S.harness.rawLabel }), { target: { value: "invalid" } });
  checkWording();
  await user.click(nav.getByRole("button", { name: S.builder.sections.preview }));
  checkWording();
});
