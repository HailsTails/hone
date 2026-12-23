import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { isRepoPath } from "../../../domain/repository/repo-path.ts";
import { isEveryValue } from "../../../domain/settings/every-value.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  mapTextToPackageScripts,
  createPackageScriptsReader,
  scannedScriptsFor,
  scriptCommandsOf,
  type SelectNamedRules,
  trackedPackagePaths,
} from "./package-script-scanner.ts";

describe("scriptCommandsOf", () => {
  it("splits a command into tokens on runs of whitespace", () => {
    const script = "eslint  src\t--max-warnings 0";

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({ outcome: "ok", value: [["eslint", "src", "--max-warnings", "0"]] });
  });

  it("keeps single- and double-quoted spans whole and removes their quotes", () => {
    const script = `eslint --rule 'hone/no-class-authoring: off' --ignore-pattern "dist/**"`;

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({
      outcome: "ok",
      value: [["eslint", "--rule", "hone/no-class-authoring: off", "--ignore-pattern", "dist/**"]],
    });
  });

  it("splits commands at &&, ||, ; and | standing alone", () => {
    const script = "tsc && eslint . || echo failed ; echo done | cat";

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({
      outcome: "ok",
      value: [["tsc"], ["eslint", "."], ["echo", "failed"], ["echo", "done"], ["cat"]],
    });
  });

  it("does not split at an operator inside quotes", () => {
    const script = `echo "a && b; c | d" 'e || f'`;

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({ outcome: "ok", value: [["echo", "a && b; c | d", "e || f"]] });
  });

  it("splits commands at the parentheses of a subshell, keeping them out of the words", () => {
    const script = "(cd src && eslint --ignore-pattern 'legacy/**' .) && (tsc)";

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({
      outcome: "ok",
      value: [["cd", "src"], ["eslint", "--ignore-pattern", "legacy/**", "."], ["tsc"]],
    });
  });

  it("keeps a parenthesis inside quotes or escaped as part of its word", () => {
    const script = String.raw`node -e "run()" ')' \(`;

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({ outcome: "ok", value: [["node", "-e", "run()", ")", "("]] });
  });

  it.each(["diff <(ls a) b", "tee >(cat) < input"])(
    "refuses process substitution in %s as shell syntax",
    (script) => {
      const read = scriptCommandsOf({ script });

      expect(read).toEqual({ outcome: "failed", error: { kind: "shell-syntax" } });
    },
  );
});

describe("trackedPackagePaths", () => {
  it("keeps only the tracked files named exactly package.json", () => {
    const tracked = {
      root: "package.json",
      nested: "packages/web/package.json",
      prefixed: "packages/web/old-package.json",
      suffixed: "package.json.bak",
      lock: "package-lock.json",
      folder: "package.json/index.ts",
    } as const;
    assert(isEveryValue(tracked, isRepoPath));

    const packagePaths = trackedPackagePaths([
      tracked.root,
      tracked.nested,
      tracked.prefixed,
      tracked.suffixed,
      tracked.lock,
      tracked.folder,
    ]);

    expect(packagePaths).toEqual(["package.json", "packages/web/package.json"]);
  });
});

describe("createPackageScriptsReader", () => {
  it("reads the scripts of the package.json at the repository path, joined to the repository root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const packagePath = "packages/web/package.json";
    assert(isRepoPath(packagePath));
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: '{ "name": "web", "scripts": { "lint": "eslint ." } }',
    });
    const readPackageScripts = createPackageScriptsReader({
      fileText: { read },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      repoRoot: repoRoot.value,
    });

    const scripts = readPackageScripts({ packagePath });

    expect(scripts).toEqual({ outcome: "ok", value: { lint: "eslint ." } });
    expect(read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/packages/web/package.json" });
  });

  it("gives no scripts for a package.json that has none", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const packagePath = "package.json";
    assert(isRepoPath(packagePath));
    const readPackageScripts = createPackageScriptsReader({
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: '{ "name": "web" }' }),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      repoRoot: repoRoot.value,
    });

    const scripts = readPackageScripts({ packagePath });

    expect(scripts).toEqual({ outcome: "ok", value: {} });
  });

  it("fails as file-unreadable, naming the package.json, when it cannot be read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const packagePath = "package.json";
    assert(isRepoPath(packagePath));
    const readPackageScripts = createPackageScriptsReader({
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "/repo/package.json",
            detail: { kind: "parser-text", parser: "node", text: "EACCES" },
          },
        }),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      repoRoot: repoRoot.value,
    });

    const scripts = readPackageScripts({ packagePath });

    expect(scripts).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: "package.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });

  it("fails as tool-failed, naming the package.json, when it holds no JSON", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const packagePath = "package.json";
    assert(isRepoPath(packagePath));
    const readPackageScripts = createPackageScriptsReader({
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{ name" }),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      repoRoot: repoRoot.value,
    });

    const scripts = readPackageScripts({ packagePath });

    expect(scripts).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "package-manifest-unparseable",
          file: "package.json",
          detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
        },
      },
    });
  });
});

describe("mapTextToPackageScripts", () => {
  it("fails as tool-failed, naming the package.json and each script that is no text", () => {
    const path = "packages/a/package.json";
    assert(isRepoPath(path));
    const text = '{ "scripts": { "lint": 7 } }';

    const scripts = mapTextToPackageScripts({ path, text });

    expect(scripts).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "package-manifest-refused",
          file: "packages/a/package.json",
          fields: [
            {
              kind: "field-refused",
              path: ["scripts", "lint"],
              refusal: { kind: "wrong-type", type: "string" },
            },
          ],
        },
      },
    });
  });
});

describe("scannedScriptsFor", () => {
  it("fails as tool-failed, naming the script whose suppressions location leaves the repository", () => {
    const path = "packages/a/package.json";
    assert(isRepoPath(path));

    const scanned = scannedScriptsFor({
      path,
      scripts: { lint: "eslint --suppressions-location ../../../elsewhere.json src" },
      selectedRules: [],
      vocabulary: {
        launchers: { names: ["eslint"], packageName: "eslint" },
        weakeningOptions: [],
        selectNamedRules: vi.fn<SelectNamedRules>(),
        suppressionLocationOptions: ["--suppressions-location"],
      },
    });

    expect(scanned).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "suppressions-location-outside-repository",
          file: "packages/a/package.json",
          script: "lint",
          location: "../../../elsewhere.json",
        },
      },
    });
  });
});
