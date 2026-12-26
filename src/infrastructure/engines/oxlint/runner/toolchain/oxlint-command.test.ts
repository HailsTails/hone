import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import {
  measurePosixOxlintArgument,
  measureWindowsOxlintArgument,
  runOxlintCommand,
  runTypedOxlintProcess,
} from "./oxlint-command.ts";

describe("measureWindowsOxlintArgument", () => {
  it("counts surrounding quotes and an escaped trailing backslash", () => {
    const argument = "C:\\a b\\";

    const units = measureWindowsOxlintArgument(argument);

    expect(units).toBe(10);
  });
});

describe("measurePosixOxlintArgument", () => {
  it("counts the argument's UTF-8 bytes and its pointer and terminator", () => {
    const argument = "src/é.ts";

    const bytes = measurePosixOxlintArgument(argument);

    expect(bytes).toBe(18);
  });
});

describe("runOxlintCommand", () => {
  it("gives the output of a process that exits with findings", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const ran = runOxlintCommand({
      cli: "--eval",
      folder,
      arguments: ['process.stdout.write("found"); process.exitCode = 1;'],
    });

    expect(ran).toEqual({ outcome: "ok", value: "found" });
  });

  it("fails as the tool with the error output of a process that exits with nothing on stdout", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const ran = runOxlintCommand({
      cli: "--eval",
      folder,
      arguments: ['process.stderr.write("broken config"); process.exitCode = 1;'],
    });

    expect(ran).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "oxlint", text: "broken config" },
      },
    });
  });

  it("fails as the tool with the signal and the error output of a process that is killed", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const ran = runOxlintCommand({
      cli: "--eval",
      folder,
      arguments: ['process.stderr.write("half a config"); process.kill(process.pid, "SIGKILL");'],
    });

    expect(ran).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-run-failed",
          failure: {
            kind: "terminated",
            signal: "SIGKILL",
            stdout: "",
            stderr: "half a config",
          },
        },
      },
    });
  });

  it("fails as the tool with the launch error when the process cannot start", () => {
    const folder = absolutePathSchema.parse("/absent-folder-for-an-oxlint-launch");

    const ran = runOxlintCommand({ cli: "--eval", folder, arguments: ["1"] });

    expect(ran).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-run-failed",
          failure: {
            kind: "launch-failed",
            parserText: {
              kind: "parser-text",
              parser: "node",
              text: expect.stringMatching(/ENOENT$/),
            },
            stdout: "",
            stderr: "",
          },
        },
      },
    });
  });

  it("fails as the tool with the status of a process that exits without a word", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const ran = runOxlintCommand({
      cli: "--eval",
      folder,
      arguments: ["process.exitCode = 37;"],
    });

    expect(ran).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "oxlint-silent-exit", status: 37 } },
    });
  });
});

describe("runTypedOxlintProcess", () => {
  it("gives the JSON of a process that exits with findings", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const ran = runTypedOxlintProcess({
      cli: "--eval",
      folder,
      arguments: ['process.stdout.write("{}"); process.exitCode = 1;'],
    });

    expect(ran).toEqual({ outcome: "ok", value: "{}" });
  });

  it("stops with the first line of each stream of a process that writes no JSON", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const ran = runTypedOxlintProcess({
      cli: "--eval",
      folder,
      arguments: [
        'process.stderr.write("out of memory\\ngoroutine 1"); process.stdout.write("tsgolint failed\\n"); process.exitCode = 1;',
      ],
    });

    expect(ran).toEqual({
      outcome: "failed",
      error: {
        kind: "oxlint-said",
        said: [
          { kind: "parser-text", parser: "oxlint", text: "out of memory" },
          { kind: "parser-text", parser: "oxlint", text: "tsgolint failed" },
        ],
      },
    });
  });

  it("stops with the exit status of a process that writes nothing", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const ran = runTypedOxlintProcess({
      cli: "--eval",
      folder,
      arguments: ["process.exitCode = 3;"],
    });

    expect(ran).toEqual({
      outcome: "failed",
      error: { kind: "oxlint-silent-exit", status: 3 },
    });
  });

  it("stops with the launch error when the process cannot start", () => {
    const folder = absolutePathSchema.parse("/absent-folder-for-an-oxlint-launch");

    const ran = runTypedOxlintProcess({ cli: "--eval", folder, arguments: ["1"] });

    assert(ran.outcome === "failed");
    assert(ran.error.kind === "oxlint-run-failed");
    assert(ran.error.failure.kind === "launch-failed");
    expect(ran.error.failure.parserText.text).toMatch(/ENOENT$/u);
  });
});
