import { assert, describe, expect, it, vi } from "vitest";

import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath, isRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { isEveryValue } from "../../../../../domain/settings/every-value.ts";
import type { SelectedNamedCheck } from "../checks-runner/checks-run-types.ts";
import { readTrackedNamedExceptions } from "./checks-tracked-exceptions.ts";
import type { PackageScriptsReader } from "./package-script-scanner.ts";
import type { ScriptOptionJudge } from "./script-option-effect.ts";
import type { SuppressionsReader } from "./suppressions-scanner.ts";

const EXPLICIT_ANY: SelectedNamedCheck = {
  ruleSet: "hone",
  reported: [],
  address: "untyped-value#explicit-any",
  symptom: "untyped-value",
  ruleId: "hone/untyped-value#explicit-any",
  options: [],
};

const SUPPRESSING_A = {
  "src/a.ts": { "hone/untyped-value#explicit-any": { count: 2 }, "no-console": { count: 1 } },
};

const trackedOver = (request: { readonly trackedPaths: readonly RepoPath[] }) =>
  readTrackedNamedExceptions({
    packageScriptsAt: vi.fn<PackageScriptsReader>(),
    suppressionsAt: vi
      .fn<SuppressionsReader>()
      .mockReturnValue({ outcome: "ok", value: SUPPRESSING_A }),
    trackedPaths: request.trackedPaths,
    selected: [EXPLICIT_ANY],
    judge: vi.fn<ScriptOptionJudge>(),
  });

describe("readTrackedNamedExceptions", () => {
  it("reports a suppression entry for the check's rule, naming the check, and none for another plugin's rule", async () => {
    const suppressionsPath = createRepoPath("eslint-suppressions.json");
    assert(suppressionsPath.outcome === "ok");

    const tracked = await trackedOver({ trackedPaths: [suppressionsPath.value] });

    expect(tracked).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          file: "src/a.ts",
          location: "eslint-suppressions.json",
          check: "untyped-value#explicit-any",
        },
      ],
    });
  });

  it("reports a package.json script option that weakens the whole run as a command-line-option naming the check", async () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");

    const outcome = await readTrackedNamedExceptions({
      packageScriptsAt: vi.fn<PackageScriptsReader>().mockReturnValue({
        outcome: "ok",
        value: { "lint:suppress": "eslint --suppress-all ." },
      }),
      suppressionsAt: vi.fn<SuppressionsReader>(),
      trackedPaths: [packageManifest.value],
      selected: [EXPLICIT_ANY],
      judge: vi
        .fn<ScriptOptionJudge>()
        .mockResolvedValue({ outcome: "ok", value: { kind: "weakens" } }),
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "command-line-option",
          location: "package.json",
          script: "lint:suppress",
          option: "--suppress-all",
          cause: { kind: "weakens-run" },
          check: "untyped-value#explicit-any",
        },
      ],
    });
  });

  it("lists the suppression entries before the package.json script options", async () => {
    const tracked = { manifest: "package.json", suppressions: "eslint-suppressions.json" } as const;
    assert(isEveryValue(tracked, isRepoPath));

    const outcome = await readTrackedNamedExceptions({
      packageScriptsAt: vi.fn<PackageScriptsReader>().mockReturnValue({
        outcome: "ok",
        value: { "lint:suppress": "eslint --suppress-all ." },
      }),
      suppressionsAt: vi
        .fn<SuppressionsReader>()
        .mockReturnValue({ outcome: "ok", value: SUPPRESSING_A }),
      trackedPaths: [tracked.manifest, tracked.suppressions],
      selected: [EXPLICIT_ANY],
      judge: vi
        .fn<ScriptOptionJudge>()
        .mockResolvedValue({ outcome: "ok", value: { kind: "weakens" } }),
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "suppression-entry",
          file: "src/a.ts",
          location: "eslint-suppressions.json",
          check: "untyped-value#explicit-any",
        },
        {
          kind: "command-line-option",
          location: "package.json",
          script: "lint:suppress",
          option: "--suppress-all",
          cause: { kind: "weakens-run" },
          check: "untyped-value#explicit-any",
        },
      ],
    });
  });

  it("reports nothing when no suppressions file or package.json is tracked", async () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");

    const tracked = await trackedOver({ trackedPaths: [srcA.value] });

    expect(tracked).toEqual({
      outcome: "ok",
      value: [],
    });
  });
});
