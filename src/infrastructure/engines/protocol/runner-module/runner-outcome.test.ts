import { assert, describe, expect, it, vi } from "vitest";

import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { checksProjectResultSchema } from "../checks/checks-runner-module-schema.ts";
import {
  createRunnerFailed,
  createRunnerInvalid,
  loadRunnerModule,
  runRunnerCall,
} from "./runner-outcome.ts";
import { remedySchema } from "./runner-result-schema.ts";

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

describe("createRunnerInvalid", () => {
  it("gives the detail as an invalid runner of the mechanism", () => {
    const invalid = createRunnerInvalid({ mechanism: "oxlint", detail: "no runner" });

    expect(invalid).toStrictEqual({
      outcome: "failed",
      error: { kind: "runner-invalid", mechanism: "oxlint", detail: "no runner" },
    });
  });
});

describe("createRunnerFailed", () => {
  it("gives the failure as a failed runner of the mechanism", () => {
    const failed = createRunnerFailed({
      mechanism: "oxlint",
      failure: { kind: "team-config-unloadable", detail: "crashed" },
    });

    expect(failed).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "oxlint",
        failure: { kind: "team-config-unloadable", detail: "crashed" },
      },
    });
  });
});

describe("loadRunnerModule", () => {
  it("loads the module at the location and gives it in the schema's shape", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const location = {
      mechanism: "oxlint",
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      path: POSIX_PATH,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    } as const;
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { fix: "f", form: "form", other: "dropped" } });

    const loaded = await loadRunnerModule({ runnerModuleOf, location, schema: remedySchema });

    expect(loaded).toStrictEqual({ outcome: "ok", value: { fix: "f", form: "form" } });
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith(location);
  });

  it("gives a module that cannot be loaded as an invalid runner of the location's mechanism", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "module-unloadable", path: "/install/runner.js", detail: "no such file" },
    });

    const loaded = await loadRunnerModule({
      runnerModuleOf,
      location: {
        mechanism: "oxlint",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
      schema: remedySchema,
    });

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: { kind: "runner-invalid", mechanism: "oxlint", detail: "no such file" },
    });
  });

  it("gives a runner whose peer is unavailable as a failed runner of the location's mechanism", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "eslint",
            peer: "optional",
            supported: "^10.15.0",
            found: { state: "not-installed" },
          },
        ],
      },
    });

    const loaded = await loadRunnerModule({
      runnerModuleOf,
      location: {
        mechanism: "eslint",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
      schema: remedySchema,
    });

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failure: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "eslint",
              peer: "optional",
              supported: "^10.15.0",
              found: { state: "not-installed" },
            },
          ],
        },
      },
    });
  });

  it("gives a module not in the schema's shape as an invalid runner of the location's mechanism", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { fix: 3, form: "form" } });

    const loaded = await loadRunnerModule({
      runnerModuleOf,
      location: {
        mechanism: "oxlint",
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        path: POSIX_PATH,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
      schema: remedySchema,
    });

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid",
        mechanism: "oxlint",
        detail: "✖ Invalid input: expected string, received number\n  → at fix",
      },
    });
  });
});

describe("runRunnerCall", () => {
  it("gives the value of a call that succeeds", async () => {
    const call = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: [{ kind: "remove", file: "a.ts" }] });

    const called = await runRunnerCall({
      mechanism: "oxlint",
      call,
      schema: checksProjectResultSchema,
    });

    expect(called).toStrictEqual({ outcome: "ok", value: [{ kind: "remove", file: "a.ts" }] });
    expect(call).toHaveBeenCalledExactlyOnceWith();
  });

  it("gives the runner's own failure as a failed runner of the mechanism", async () => {
    const call = vi.fn().mockResolvedValue({
      outcome: "failed",
      error: { kind: "team-config-unloadable", detail: "crashed" },
    });

    const called = await runRunnerCall({
      mechanism: "oxlint",
      call,
      schema: checksProjectResultSchema,
    });

    expect(called).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "oxlint",
        failure: { kind: "team-config-unloadable", detail: "crashed" },
      },
    });
  });

  it("gives output not in the schema's shape as invalid output of the mechanism", async () => {
    const call = vi.fn().mockReturnValue({ outcome: "ok", value: "four" });

    const called = await runRunnerCall({
      mechanism: "oxlint",
      call,
      schema: checksProjectResultSchema,
    });

    expect(called).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "oxlint",
        failure: { kind: "runner-invalid-output", detail: "✖ Invalid input" },
      },
    });
  });

  it("gives a call that rejects as invalid output of the mechanism", async () => {
    const call = vi.fn().mockRejectedValue(new Error("gone"));

    const called = await runRunnerCall({
      mechanism: "oxlint",
      call,
      schema: checksProjectResultSchema,
    });

    expect(called).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "oxlint",
        failure: {
          kind: "runner-invalid-output",
          detail: "the runner call threw or rejected: gone",
        },
      },
    });
  });
});
