import { expect, it, vi } from "vitest";
import { createSystemKeychain } from "../src/keychain.js";

function fixture(platform: NodeJS.Platform = "linux") {
  const spawn = vi.fn<NonNullable<Parameters<typeof createSystemKeychain>[0]>["spawn"] & {}>(() => ({
    status: 0, stdout: "", stderr: "", signal: null,
  }));
  const onPath = vi.fn(() => true);
  return { spawn, onPath, keychain: createSystemKeychain({ platform, spawn, onPath }) };
}

it("uses secret-tool on Linux with the service and account, sending secrets only on stdin", () => {
  const { keychain, spawn } = fixture();
  const secret = 'secret-"\\$()';
  keychain.set("ada", secret);
  expect(spawn).toHaveBeenCalledWith("secret-tool", ["store", "--label", "CodecAI ada", "service", "codecai-agents", "account", "ada"], expect.objectContaining({ input: secret, encoding: "utf8", timeout: 10_000 }));
  expect(JSON.stringify(spawn.mock.calls[0][1])).not.toContain(secret);
  expect(spawn.mock.calls[0][2].shell).toBeUndefined();
  spawn.mockReturnValueOnce({ status: 0, stdout: secret + "\n", stderr: "", signal: null });
  expect(keychain.get("ada")).toBe(secret);
  keychain.delete("ada");
  expect(spawn.mock.calls[1][1]).toEqual(["lookup", "service", "codecai-agents", "account", "ada"]);
  expect(spawn.mock.calls[2][1]).toEqual(["clear", "service", "codecai-agents", "account", "ada"]);
});

it("uses security's quoted interactive input on macOS without a shell or secrets in arguments", () => {
  const { keychain, spawn } = fixture("darwin");
  const secret = 'key"\\$(test)';
  keychain.set("ada", secret);
  expect(spawn).toHaveBeenCalledWith("security", ["-i"], expect.objectContaining({ input: 'add-generic-password -U -s codecai-agents -a "ada" -w "key\\"\\\\$(test)"\n' }));
  expect(spawn.mock.calls[0][2].shell).toBeUndefined();
  keychain.get("ada");
  keychain.delete("ada");
  expect(spawn.mock.calls[1][1]).toEqual(["find-generic-password", "-s", "codecai-agents", "-a", "ada", "-w"]);
  expect(spawn.mock.calls[2][1]).toEqual(["delete-generic-password", "-s", "codecai-agents", "-a", "ada"]);
});

it.each(["linux", "darwin"] as const)("accepts absent entries on %s", (platform) => {
  const { keychain, spawn } = fixture(platform);
  spawn.mockReturnValue({ status: platform === "linux" ? 1 : 44, stdout: "", stderr: "", signal: null });
  expect(keychain.get("ada")).toBeUndefined();
  expect(() => keychain.delete("ada")).not.toThrow();
  expect(() => keychain.set("ada", "secret")).toThrow(expect.objectContaining({ code: "keychain" }));
});

it.each(["status", "error", "signal", "throw"])("discards secrets and tool output from a spawn %s", (kind) => {
  const { keychain, spawn } = fixture();
  const sensitive = "private-secret /private/path";
  if (kind === "throw") spawn.mockImplementation(() => { throw new Error(sensitive); });
  else spawn.mockReturnValue({
    status: kind === "status" ? 1 : 0, stdout: sensitive, stderr: sensitive,
    error: kind === "error" ? new Error(sensitive) : undefined, signal: kind === "signal" ? "SIGKILL" : null,
  });
  try { keychain.set("ada", sensitive); throw new Error("Expected a failure"); }
  catch (error) {
    expect(error).toMatchObject({ code: "keychain", message: "keychain" });
    expect(String(error)).not.toContain(sensitive);
    expect(error).not.toHaveProperty("cause");
  }
});

it.each(["win32", "linux", "darwin"] as const)("reports missing keychain tools on %s without spawning", (platform) => {
  const { keychain, spawn, onPath } = fixture(platform);
  onPath.mockReturnValue(false);
  expect(keychain.available()).toBe(false);
  expect(() => keychain.set("ada", "secret")).toThrow(expect.objectContaining({ code: "keychain" }));
  expect(spawn).not.toHaveBeenCalled();
});

it.each(["", "secret\ncommand", "secret\0", "secret\u007f"])("rejects invalid key text before spawning: %j", (secret) => {
  const { keychain, spawn } = fixture("darwin");
  expect(() => keychain.set("ada", secret)).toThrow(expect.objectContaining({ code: "keychain" }));
  expect(spawn).not.toHaveBeenCalled();
});
