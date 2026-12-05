// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { S } from "../src/strings";
import { App } from "../ui/src/App";
import { listAgents } from "../ui/src/lib/agent-store";
import { AGENT_STORE_KEY } from "../ui/src/lib/storage-keys";
import { HARNESS_BLOCKS, MEMORY_CATEGORIES } from "../ui/src/lib/agent-data";
import { harnessToConfig } from "../ui/src/lib/harness-config";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, "", "#/"); });

async function openBuilder() {
  const user = userEvent.setup();
  const view = render(createElement(App));
  await user.click(screen.getByRole("link", { name: S.home.newAgent }));
  return { user, ...view };
}

function section(name: keyof typeof S.builder.sections) {
  return within(screen.getByRole("tablist", { name: S.builder.navigation })).getByRole("tab", { name: S.builder.sections[name] });
}
function textbox(name: string) { return screen.getByRole("textbox", { name }) as HTMLInputElement; }
function select(name: string) { return screen.getByRole("combobox", { name }) as HTMLSelectElement; }
function skillList(attached: boolean) { return within(screen.getByRole("region", { name: attached ? S.skills.attached : S.skills.available })); }
function skillRow(name: string, attached: boolean) { return within(skillList(attached).getByText(name).closest("li")!); }
function attachedNames() { return skillList(true).queryAllByRole("listitem").map((row) => row.querySelector("strong")?.textContent); }

it("opens in the main panel and navigates all seven sections", async () => {
  const { user } = await openBuilder();
  expect(within(screen.getByRole("main")).getByRole("heading", { name: S.builder.title })).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText(S.home.noAgents)).toBeNull();
  expect(screen.getByRole("tablist", { name: S.builder.navigation }).querySelectorAll("button")).toHaveLength(7);
  for (const key of Object.keys(S.builder.sections) as (keyof typeof S.builder.sections)[]) {
    await user.click(section(key));
    expect(screen.getByRole("heading", { name: S.builder.sections[key], level: 2 })).toBeTruthy();
    expect(section(key).getAttribute("aria-selected")).toBe("true");
  }
});

it("fills identity and resets the model when changing backends", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Ada");
  await user.type(textbox(S.identity.role), "Code helper");
  await user.click(screen.getByRole("radio", { name: S.identity.colors.violet }));
  await user.click(section("backend"));
  for (const [backend, model] of [["claude", "claude-opus-4"], ["codex", "gpt-5.1-codex"], ["gpt", "gpt-4.1-mini"]]) {
    await user.selectOptions(select(S.backend.picker), backend);
    await user.selectOptions(select(S.backend.model), model);
    expect(select(S.backend.model).value).toBe(model);
  }
  await user.selectOptions(select(S.backend.picker), "codex");
  expect(select(S.backend.model).value).toBe("gpt-5-codex");
  expect(screen.queryByRole("option", { name: S.backend.models.gpt41mini })).toBeNull();
  await user.click(section("identity"));
  expect(textbox(S.identity.name).value).toBe("Ada");
  expect(textbox(S.identity.role).value).toBe("Code helper");
  expect(screen.getByRole("radio", { name: S.identity.colors.violet }).getAttribute("aria-checked")).toBe("true");
});

it("requires a name, jumps to Identity, and focuses the inline error field", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "   ");
  await user.click(section("tools"));
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(screen.getByRole("alert").textContent).toBe(S.identity.nameError);
  expect(textbox(S.identity.name).getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(textbox(S.identity.name));
  expect(listAgents()).toEqual([]);
  await user.type(textbox(S.identity.name), "Ada");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("applies all templates and confirms before replacing existing instructions", async () => {
  const { user } = await openBuilder();
  await user.click(section("harness"));
  await user.click(screen.getByRole("button", { name: S.harness.templates.coding }));
  expect(screen.queryByRole("dialog")).toBeNull();
  for (const key of HARNESS_BLOCKS) expect(textbox(S.harness.blocks[key]).value).toBe(S.harness.templateText.coding[key]);
  await user.click(screen.getByRole("button", { name: S.harness.templates.study }));
  expect(screen.getByRole("dialog", { name: S.harness.replaceTitle })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: S.harness.keep }));
  expect(textbox(S.harness.blocks.does).value).toBe(S.harness.templateText.coding.does);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: S.harness.templates.study }));
  for (const template of ["study", "blank"] as const) {
    await user.click(screen.getByRole("button", { name: S.harness.templates[template] }));
    await user.click(screen.getByRole("button", { name: S.harness.replace }));
    for (const key of HARNESS_BLOCKS) expect(textbox(S.harness.blocks[key]).value).toBe(S.harness.templateText[template][key]);
  }
});

it("syncs the form and raw editor in both directions without losing whitespace", async () => {
  const { user } = await openBuilder();
  await user.click(section("harness"));
  const harness = { does: "Build tools.\n\n", always: "\nRun tests.  ", never: "Guess.", communicates: "Use examples." };
  for (const key of HARNESS_BLOCKS) fireEvent.change(textbox(S.harness.blocks[key]), { target: { value: harness[key] } });
  await user.click(screen.getByRole("checkbox", { name: S.harness.raw }));
  expect(textbox(S.harness.rawLabel).value).toBe(harnessToConfig(harness));
  const changed = { ...harness, does: "Review tools.\n\n" };
  fireEvent.change(textbox(S.harness.rawLabel), { target: { value: harnessToConfig(changed) } });
  await user.click(screen.getByRole("checkbox", { name: S.harness.raw }));
  for (const key of HARNESS_BLOCKS) expect(textbox(S.harness.blocks[key]).value).toBe(changed[key]);
  await user.type(textbox(S.harness.blocks.never), " Invent results.");
  await user.click(screen.getByRole("checkbox", { name: S.harness.raw }));
  expect(textbox(S.harness.rawLabel).value).toContain("Guess. Invent results.");
});

it("keeps invalid raw text, blocks form switching and saving, and preserves the last valid form", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Ada");
  await user.click(section("harness"));
  await user.click(screen.getByRole("button", { name: S.harness.templates.coding }));
  await user.click(screen.getByRole("checkbox", { name: S.harness.raw }));
  const valid = textbox(S.harness.rawLabel).value;
  const invalid = valid.replace(`## ${S.harness.blocks.always}`, "## Renamed heading");
  fireEvent.change(textbox(S.harness.rawLabel), { target: { value: invalid } });
  expect(screen.getByRole("alert").textContent).toBe(S.harness.rawError);
  await user.click(screen.getByRole("checkbox", { name: S.harness.raw }));
  expect(textbox(S.harness.rawLabel).value).toBe(invalid);
  await user.click(section("preview"));
  await user.type(textbox(S.preview.prompt), "Hello.");
  expect((screen.getByRole("button", { name: S.preview.send }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(textbox(S.harness.rawLabel).value).toBe(invalid);
  expect(listAgents()).toEqual([]);
  await user.click(screen.getByRole("button", { name: S.harness.templates.blank }));
  await user.click(screen.getByRole("button", { name: S.harness.keep }));
  expect(textbox(S.harness.rawLabel).value).toBe(invalid);
  fireEvent.change(textbox(S.harness.rawLabel), { target: { value: valid } });
  await user.click(screen.getByRole("checkbox", { name: S.harness.raw }));
  for (const key of HARNESS_BLOCKS) expect(textbox(S.harness.blocks[key]).value).toBe(S.harness.templateText.coding[key]);
});

it("adds, removes, and reorders skills by click and keyboard", async () => {
  const { user } = await openBuilder();
  await user.click(section("skills"));
  await user.click(skillRow(S.skills.names.testing, false).getByRole("button", { name: S.skills.add }));
  skillRow(S.skills.names.review, false).getByRole("button", { name: S.skills.add }).focus();
  await user.keyboard("{Enter}");
  await user.click(skillRow(S.skills.names.debug, false).getByRole("button", { name: S.skills.add }));
  expect(attachedNames()).toEqual([S.skills.names.testing, S.skills.names.review, S.skills.names.debug]);
  skillRow(S.skills.names.debug, true).getByRole("button", { name: S.skills.up }).focus();
  await user.keyboard(" ");
  expect(attachedNames()).toEqual([S.skills.names.testing, S.skills.names.debug, S.skills.names.review]);
  await user.click(skillRow(S.skills.names.testing, true).getByRole("button", { name: S.skills.down }));
  await user.click(skillRow(S.skills.names.testing, true).getByRole("button", { name: S.skills.remove }));
  expect(attachedNames()).toEqual([S.skills.names.debug, S.skills.names.review]);
  await user.click(section("identity"));
  await user.type(textbox(S.identity.name), "Ordered");
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(listAgents()[0].skills).toEqual(["debug", "review"]);
});

it("supports native drag and drop to add, reorder, and remove skills", async () => {
  const { user } = await openBuilder();
  await user.click(section("skills"));
  const values = new Map<string, string>();
  const dataTransfer = { setData: (key: string, value: string) => values.set(key, value), getData: (key: string) => values.get(key) ?? "", effectAllowed: "" };
  function drag(name: string, attached: boolean, target: Element) {
    const source = skillList(attached).getByText(name).closest("li")!;
    fireEvent.dragStart(source, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
  }
  const attached = screen.getByRole("region", { name: S.skills.attached });
  drag(S.skills.names.review, false, attached);
  drag(S.skills.names.testing, false, attached);
  drag(S.skills.names.testing, true, skillList(true).getByText(S.skills.names.review).closest("li")!);
  expect(attachedNames()).toEqual([S.skills.names.testing, S.skills.names.review]);
  drag(S.skills.names.testing, true, skillList(true).getByText(S.skills.names.testing).closest("li")!);
  expect(attachedNames()).toEqual([S.skills.names.testing, S.skills.names.review]);
  drag(S.skills.names.review, true, screen.getByRole("region", { name: S.skills.available }));
  expect(attachedNames()).toEqual([S.skills.names.testing]);
  values.set("application/x-codecai-skill", "unrecognized");
  fireEvent.drop(attached, { dataTransfer });
  expect(attachedNames()).toEqual([S.skills.names.testing]);
});

it("toggles all five memory categories, keeps seed context, and persists tool permissions", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Study helper");
  await user.click(section("memory"));
  for (const key of MEMORY_CATEGORIES) {
    const toggle = screen.getByRole("checkbox", { name: S.memory.categories[key] });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  }
  await user.click(screen.getByRole("checkbox", { name: S.memory.categories.corrections }));
  await user.type(textbox(S.memory.seed), "We are studying compilers.");
  await user.click(section("tools"));
  expect(select(S.tools.githubPermission).disabled).toBe(true);
  expect(select(S.tools.terminalPermission).value).toBe("none");
  expect(select(S.tools.terminalPermission).disabled).toBe(false);
  expect(screen.queryByRole("checkbox", { name: S.tools.names.terminal })).toBeNull();
  for (const name of [S.tools.names.github, S.tools.names.canvas, S.tools.names.files, S.tools.names.web]) await user.click(screen.getByRole("checkbox", { name }));
  await user.selectOptions(select(S.tools.githubPermission), "write");
  const canvasRow = screen.getByRole("checkbox", { name: S.tools.names.canvas }).closest(".tool-row")!;
  expect(within(canvasRow as HTMLElement).queryByRole("combobox")).toBeNull();
  expect(within(canvasRow as HTMLElement).getByText(S.tools.permissions.read)).toBeTruthy();
  await user.type(textbox(S.tools.directory), "/home/student/project");
  await user.selectOptions(select(S.tools.terminalPermission), "allowed");
  await user.type(textbox(S.tools.allowedCommands), "npm test\nnpm run build");
  await user.selectOptions(select(S.tools.terminalPermission), "full");
  expect(screen.queryByRole("textbox", { name: S.tools.allowedCommands })).toBeNull();
  await user.selectOptions(select(S.tools.terminalPermission), "none");
  await user.selectOptions(select(S.tools.terminalPermission), "allowed");
  expect(textbox(S.tools.allowedCommands).value).toBe("npm test\nnpm run build");
  await user.click(section("memory"));
  expect(textbox(S.memory.seed).value).toBe("We are studying compilers.");
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  const saved = listAgents()[0];
  expect(saved.memory).toEqual({ categories: { decisions: true, corrections: false, preferences: true, domain: true, history: true }, seed: "We are studying compilers." });
  expect(saved.tools).toEqual({
    github: { enabled: true, permission: "write" }, canvas: { enabled: true },
    files: { enabled: true, directory: "/home/student/project" }, web: { enabled: true },
    terminal: { permission: "allowed", allowedCommands: "npm test\nnpm run build" },
  });
});

it("simulates a response containing the prompt and the current harness without a network call", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const { user } = await openBuilder();
  await user.click(section("harness"));
  await user.click(screen.getByRole("button", { name: S.harness.templates.study }));
  await user.click(section("preview"));
  expect((screen.getByRole("button", { name: S.preview.send }) as HTMLButtonElement).disabled).toBe(true);
  await user.type(textbox(S.preview.prompt), "Explain parsing.{Enter}");
  const response = screen.getByRole("status", { name: S.preview.response });
  expect(response.textContent).toContain("Explain parsing.");
  expect(response.textContent).toContain(harnessToConfig(S.harness.templateText.study));
  expect(fetch).not.toHaveBeenCalled();
  await user.click(section("identity"));
  await user.click(section("preview"));
  expect(textbox(S.preview.prompt).value).toBe("Explain parsing.");
  expect(screen.getByRole("status", { name: S.preview.response }).textContent).toBe(response.textContent);
});

it("saves a card with name, role, and backend, hides the home empty state, and reloads from storage", async () => {
  const { user, unmount } = await openBuilder();
  await user.type(textbox(S.identity.name), " Ada ");
  await user.type(textbox(S.identity.role), "Code helper");
  await user.click(section("backend"));
  await user.selectOptions(select(S.backend.picker), "codex");
  await user.selectOptions(select(S.backend.model), "gpt-5.1-codex");
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(screen.queryByRole("heading", { name: S.builder.title })).toBeNull();
  expect(screen.queryByText(S.home.noAgents)).toBeNull();
  const saved = listAgents()[0];
  expect(saved.identity.name).toBe("Ada");
  expect(saved.backend).toEqual({ id: "codex", model: "gpt-5.1-codex" });
  expect(saved.id).toBeTruthy();
  expect(Number.isFinite(Date.parse(saved.createdAt))).toBe(true);
  function checkCard() {
    const library = within(screen.getByRole("complementary"));
    expect(library.getByRole("heading", { name: S.nav.agentLibrary })).toBeTruthy();
    const card = library.getByRole("heading", { name: "Ada" }).closest("li")!;
    expect(within(card).getByText("Code helper")).toBeTruthy();
    expect(within(card).getByText(S.backend.names.codex)).toBeTruthy();
  }
  checkCard();
  unmount();
  render(createElement(App));
  checkCard();
  expect(screen.queryByText(S.home.noAgents)).toBeNull();
  await user.click(screen.getByRole("link", { name: S.home.newAgent }));
  await user.type(textbox(S.identity.name), "Second agent");
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(listAgents().map((agent) => agent.identity.name)).toEqual(["Ada", "Second agent"]);
});

it("cancels without saving and opens a fresh draft next time", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Unsaved agent");
  await user.click(section("harness"));
  await user.click(screen.getByRole("button", { name: S.harness.templates.coding }));
  await user.click(screen.getByRole("button", { name: S.builder.cancel }));
  expect(screen.getByText(S.home.noAgents)).toBeTruthy();
  expect(localStorage.getItem(AGENT_STORE_KEY)).toBeNull();
  await user.click(screen.getByRole("link", { name: S.home.newAgent }));
  expect(textbox(S.identity.name).value).toBe("");
  await user.click(section("harness"));
  expect(textbox(S.harness.blocks.does).value).toBe("");
});

it("keeps the draft open after a failed save and allows retry", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Ada");
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(screen.getByRole("alert").textContent).toBe(S.builder.saveError);
  expect(textbox(S.identity.name).value).toBe("Ada");
  write.mockRestore();
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(listAgents()).toHaveLength(1);
});

it("opens home with an empty library when saved agents are corrupt", () => {
  localStorage.setItem(AGENT_STORE_KEY, '[{"id":"incomplete"}]');
  render(createElement(App));
  expect(screen.getByText(S.home.noAgents)).toBeTruthy();
});

it("focuses Name on opening, then leaves focus on section tabs during navigation", async () => {
  const { user } = await openBuilder();
  expect(document.activeElement).toBe(textbox(S.identity.name));
  await user.click(section("backend"));
  await user.click(section("identity"));
  expect(document.activeElement).toBe(section("identity"));
  await user.keyboard("{ArrowDown}");
  expect(document.activeElement).toBe(section("backend"));
  expect(section("backend").getAttribute("aria-selected")).toBe("true");
});

it("blocks saving with an empty enabled directory and focuses the field in Tools", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Ada");
  await user.click(section("tools"));
  await user.click(screen.getByRole("checkbox", { name: S.tools.names.files }));
  await user.type(textbox(S.tools.directory), "   ");
  await user.click(section("memory"));
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(section("tools").getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("alert").textContent).toBe(S.tools.directoryError);
  expect(document.activeElement).toBe(textbox(S.tools.directory));
  expect(textbox(S.tools.directory).getAttribute("aria-invalid")).toBe("true");
  expect(listAgents()).toEqual([]);
  await user.type(textbox(S.tools.directory), "/tmp/project");
  expect(screen.queryByRole("alert")).toBeNull();
  await user.clear(textbox(S.tools.directory));
  expect(screen.getByRole("alert").textContent).toBe(S.tools.directoryError);
  await user.click(screen.getByRole("checkbox", { name: S.tools.names.files }));
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(listAgents()[0].tools.files.enabled).toBe(false);
  expect(listAgents()[0].tools.terminal).toEqual({ permission: "none", allowedCommands: "" });
});

it("shows and logs a generic error for failures outside storage writes", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Ada");
  const error = new Error("UUID failed");
  const uuid = vi.spyOn(crypto, "randomUUID").mockImplementation(() => { throw error; });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(screen.getByRole("alert").textContent).toBe(S.common.error);
  expect(log).toHaveBeenCalledWith(error);
  expect(textbox(S.identity.name).value).toBe("Ada");
  expect(listAgents()).toEqual([]);
  uuid.mockRestore();
  await user.click(screen.getByRole("button", { name: S.builder.save }));
  expect(listAgents()).toHaveLength(1);
});

it.each([S.nav.agentLibrary, S.nav.projects])("confirms before a changed draft leaves for %s", async (destination) => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Unsaved");
  const link = within(screen.getByRole("navigation")).getByRole("link", { name: destination });
  await user.click(link);
  const dialog = await screen.findByRole("dialog", { name: S.builder.leaveTitle });
  expect(within(dialog).getByRole("button", { name: S.common.close })).toBeTruthy();
  await user.click(within(dialog).getByRole("button", { name: S.builder.stay }));
  expect(textbox(S.identity.name).value).toBe("Unsaved");
  await waitFor(() => expect(location.hash).toBe("#/agents/new"));
  await user.click(link);
  await screen.findByRole("dialog", { name: S.builder.leaveTitle });
  await user.click(screen.getByRole("button", { name: S.builder.discard }));
  expect(screen.queryByRole("heading", { name: S.builder.title })).toBeNull();
  expect(within(screen.getByRole("main")).getByRole("heading", { name: destination })).toBeTruthy();
  expect(listAgents()).toEqual([]);
});

it("guards browser Back, restores a declined draft, and follows Back after confirmation", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Unsaved");
  history.back();
  await screen.findByRole("dialog", { name: S.builder.leaveTitle });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(location.hash).toBe("#/agents/new"));
  expect(textbox(S.identity.name).value).toBe("Unsaved");
  history.back();
  await screen.findByRole("dialog", { name: S.builder.leaveTitle });
  await user.click(screen.getByRole("button", { name: S.builder.discard }));
  expect(screen.getByText(S.home.noAgents)).toBeTruthy();
  history.forward();
  await screen.findByRole("heading", { name: S.builder.title });
  expect(textbox(S.identity.name).value).toBe("");
});

it("guards direct hash changes containing invalid raw edits", async () => {
  const { user } = await openBuilder();
  await user.click(section("harness"));
  await user.click(screen.getByRole("checkbox", { name: S.harness.raw }));
  fireEvent.change(textbox(S.harness.rawLabel), { target: { value: "Unfinished instructions" } });
  location.hash = "#/unknown-route";
  await screen.findByRole("dialog", { name: S.builder.leaveTitle });
  await user.click(screen.getByRole("button", { name: S.common.close }));
  expect(textbox(S.harness.rawLabel).value).toBe("Unfinished instructions");
  await waitFor(() => expect(location.hash).toBe("#/agents/new"));
  await user.click(screen.getByRole("button", { name: S.builder.cancel }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(location.hash).toBe("#/");
  expect(listAgents()).toEqual([]);
});

it("allows Back without confirmation after a draft is restored to its initial values", async () => {
  const { user } = await openBuilder();
  await user.type(textbox(S.identity.name), "Removed");
  await user.clear(textbox(S.identity.name));
  history.back();
  await screen.findByText(S.home.noAgents);
  expect(screen.queryByRole("dialog")).toBeNull();
});
