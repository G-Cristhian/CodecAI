// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it } from "vitest";
import { deferred, savedAgent } from "./agent-fixtures.js";
import { S } from "../src/strings.js";
import { App } from "../ui/src/App";
import { installFakeBridge } from "./fake-bridge.js";

beforeEach(async () => { await installFakeBridge(); });

afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, "", "#/");
  document.documentElement.removeAttribute("data-theme");
});

it("shows both home sections and opens New Agent while New Project remains a placeholder", async () => {
  const user = userEvent.setup();
  render(createElement(App));
  const nav = within(screen.getByRole("navigation"));
  expect(nav.getByRole("link", { name: S.nav.agentLibrary }).getAttribute("href")).toBe("#/agents");
  expect(nav.getByRole("link", { name: S.nav.projects }).getAttribute("href")).toBe("#/projects");

  const agents = within(screen.getByRole("region", { name: S.nav.agentLibrary }));
  const projects = within(screen.getByRole("region", { name: S.nav.projects }));
  expect(agents.getByRole("heading", { name: S.nav.agentLibrary })).toBeTruthy();
  expect(projects.getByRole("heading", { name: S.nav.projects })).toBeTruthy();
  expect(agents.getByText(S.home.noAgents)).toBeTruthy();
  expect(projects.getByText(S.home.noProjects)).toBeTruthy();

  await user.click(projects.getByRole("button", { name: S.home.newProject }));
  await user.click(agents.getByRole("link", { name: S.home.newAgent }));
  expect(screen.getByRole("heading", { name: S.builder.title })).toBeTruthy();
  expect(location.hash).toBe("#/agents/new");
});

it("opens the builder from its hash and follows links from a clean draft without confirmation", async () => {
  history.replaceState(null, "", "#/agents/new");
  const user = userEvent.setup();
  render(createElement(App));
  expect(screen.getByRole("heading", { name: S.builder.title })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: S.nav.projects }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("heading", { name: S.builder.title })).toBeNull();
  expect(screen.getByText(S.home.noProjects)).toBeTruthy();
  expect(screen.queryByText(S.home.noAgents)).toBeNull();
  await user.click(screen.getByRole("link", { name: S.nav.agentLibrary }));
  expect(screen.getByText(S.home.noAgents)).toBeTruthy();
  expect(screen.queryByText(S.home.noProjects)).toBeNull();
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
  await user.click(screen.getByRole("link", { name: S.home.newAgent }));
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  checkWording();
  const nav = within(screen.getByRole("tablist", { name: S.builder.navigation }));
  for (const label of Object.values(S.builder.sections)) {
    await user.click(nav.getByRole("tab", { name: label }));
    checkWording();
  }
  await user.click(nav.getByRole("tab", { name: S.builder.sections.harness }));
  await user.click(screen.getByRole("button", { name: S.harness.templates.coding }));
  await user.click(screen.getByRole("button", { name: S.harness.templates.study }));
  checkWording();
});

it("loads saved agents from the bridge on startup", async () => {
  const bridge = await installFakeBridge([savedAgent()]);
  render(createElement(App));
  await screen.findByRole("heading", { name: "Ada" });
  expect(bridge.list).toHaveBeenCalledOnce();
  expect(screen.queryByText(S.home.noAgents)).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("shows an empty library and a short message when the first load fails", async () => {
  const bridge = await installFakeBridge();
  bridge.list.mockResolvedValueOnce({ ok: false, code: "storage" });
  render(createElement(App));
  expect((await screen.findByRole("alert")).textContent).toBe(S.library.loadError);
  expect(screen.getByText(S.home.noAgents)).toBeTruthy();
  expect(bridge.save).not.toHaveBeenCalled();
});

it("confirms deletion, keeps the card on cancel, and removes the card without reloading the library", async () => {
  const bridge = await installFakeBridge([savedAgent()]);
  const user = userEvent.setup();
  render(createElement(App));
  await user.click(await screen.findByRole("link", { name: "Ada" }));
  await screen.findByRole("heading", { name: "Ada", level: 1 });
  await user.click(screen.getByRole("button", { name: S.profile.delete }));
  let dialog = await screen.findByRole("dialog", { name: S.library.deleteTitle });
  expect(within(dialog).getByText("Ada")).toBeTruthy();
  await user.click(within(dialog).getByRole("button", { name: S.library.keep }));
  expect(bridge.delete).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: "Ada", level: 1 })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: S.profile.delete }));
  dialog = await screen.findByRole("dialog", { name: S.library.deleteTitle });
  await user.click(within(dialog).getByRole("button", { name: S.library.delete }));
  expect(bridge.delete).toHaveBeenCalledExactlyOnceWith("ada");
  expect(bridge.list).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByRole("heading", { name: "Ada" })).toBeNull();
  expect(screen.getByText(S.home.noAgents)).toBeTruthy();
});

it("keeps the card and confirmation open when deletion fails and allows retry", async () => {
  const bridge = await installFakeBridge([savedAgent()]);
  bridge.delete.mockResolvedValueOnce({ ok: false, code: "storage" });
  const user = userEvent.setup();
  render(createElement(App));
  await user.click(await screen.findByRole("link", { name: "Ada" }));
  await user.click(await screen.findByRole("button", { name: S.profile.delete }));
  const dialog = await screen.findByRole("dialog", { name: S.library.deleteTitle });
  await user.click(within(dialog).getByRole("button", { name: S.library.delete }));
  expect(within(dialog).getByRole("alert").textContent).toBe(S.library.deleteError);
  expect(screen.getByRole("heading", { name: "Ada", level: 1, hidden: true })).toBeTruthy();
  expect(bridge.list).toHaveBeenCalledOnce();
  await user.click(within(dialog).getByRole("button", { name: S.library.delete }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByRole("heading", { name: "Ada" })).toBeNull();
  expect(bridge.list).toHaveBeenCalledOnce();
});

it("waits for confirmed deletion to finish before removing the card", async () => {
  const bridge = await installFakeBridge([savedAgent()]);
  const paused = deferred();
  const remove = bridge.delete.getMockImplementation()!;
  bridge.delete.mockImplementationOnce(async (id) => { await paused.promise; return remove(id); });
  const user = userEvent.setup();
  render(createElement(App));
  await user.click(await screen.findByRole("link", { name: "Ada" }));
  await user.click(await screen.findByRole("button", { name: S.profile.delete }));
  const dialog = await screen.findByRole("dialog", { name: S.library.deleteTitle });
  const confirm = within(dialog).getByRole("button", { name: S.library.delete }) as HTMLButtonElement;
  await user.click(confirm);
  expect(confirm.disabled).toBe(true);
  expect(screen.getByRole("heading", { name: "Ada", level: 1, hidden: true })).toBeTruthy();
  expect(bridge.list).toHaveBeenCalledOnce();
  await user.click(confirm);
  expect(bridge.delete).toHaveBeenCalledOnce();
  await act(async () => { paused.resolve(); });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByRole("heading", { name: "Ada" })).toBeNull();
});
