import { describe, expect, it } from "vitest";

import { createCommandShimLaunch } from "./command-shim-launch.ts";

describe("createCommandShimLaunch", () => {
  it("runs the shim through the environment's command processor, each argument quoted and its quotes and spaces caret-escaped twice", () => {
    const launch = createCommandShimLaunch({
      executable: "pnpm",
      arguments: ["add", "C:\\Proof Scratch\\hone-3.0.0.tgz"],
      environment: { comspec: "C:\\Windows\\system32\\cmd.exe", path: "C:\\bin" },
    });

    expect(launch).toEqual({
      command: "C:\\Windows\\system32\\cmd.exe",
      commandArguments: [
        "/d",
        "/s",
        "/c",
        '"pnpm ^^^"add^^^" ^^^"C:\\Proof^^^ Scratch\\hone-3.0.0.tgz^^^""',
      ],
    });
  });

  it("keeps an argument's quotes, ampersand, trailing backslash and emptiness from the command processor", () => {
    const launch = createCommandShimLaunch({
      executable: "npm",
      arguments: ["run", 'say "hi" & exit', "trailing\\", ""],
      environment: { comspec: "C:\\Windows\\system32\\cmd.exe" },
    });

    expect(launch).toEqual({
      command: "C:\\Windows\\system32\\cmd.exe",
      commandArguments: [
        "/d",
        "/s",
        "/c",
        '"npm ^^^"run^^^" ^^^"say^^^ \\^^^"hi\\^^^"^^^ ^^^&^^^ exit^^^" ^^^"trailing\\\\^^^" ^^^"^^^""',
      ],
    });
  });

  it("caret-escapes the shim's own path, leaving it unquoted", () => {
    const launch = createCommandShimLaunch({
      executable: "C:\\Tools(x86)\\pnpm.cmd",
      arguments: ["--version"],
      environment: { comspec: "C:\\Windows\\system32\\cmd.exe" },
    });

    expect(launch).toEqual({
      command: "C:\\Windows\\system32\\cmd.exe",
      commandArguments: ["/d", "/s", "/c", '"C:\\Tools^(x86^)\\pnpm.cmd ^^^"--version^^^""'],
    });
  });

  it("reads the command processor's variable in any case", () => {
    const launch = createCommandShimLaunch({
      executable: "npm",
      arguments: ["--version"],
      environment: { comSpec: "D:\\Tools\\cmd.exe" },
    });

    expect(launch).toEqual({
      command: "D:\\Tools\\cmd.exe",
      commandArguments: ["/d", "/s", "/c", '"npm ^^^"--version^^^""'],
    });
  });

  it("falls back to cmd.exe when the environment names no command processor", () => {
    const launch = createCommandShimLaunch({
      executable: "npm",
      arguments: ["--version"],
      environment: { path: "C:\\bin" },
    });

    expect(launch).toEqual({
      command: "cmd.exe",
      commandArguments: ["/d", "/s", "/c", '"npm ^^^"--version^^^""'],
    });
  });
});
