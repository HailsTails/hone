import { describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import {
  measurePosixOxlintArgument,
  measureWindowsOxlintArgument,
  runOxlintCommand,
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
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "broken config" } },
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
          kind: "unconverted",
          text: expect.stringMatching(/\bSIGKILL\n.*half a config$/su),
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
        detail: { kind: "unconverted", text: expect.stringMatching(/ENOENT$/) },
      },
    });
  });
});
