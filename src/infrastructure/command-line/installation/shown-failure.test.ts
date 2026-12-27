import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "./package-link.ts";
import { mapFailureToShown, mapRunLoadFailureToShown } from "./shown-failure.ts";

const WINDOWS = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\work" });

const REPO_ROOT = "C:\\work\\my repo";

describe("mapFailureToShown", () => {
  it.each([
    {
      failure: {
        kind: "upgrade-needed",
        path: "C:\\work\\my repo\\disciplines.json",
        outdated: "version-one-file",
      },
      shown: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
    },
    {
      failure: {
        kind: "engine-invalid",
        engine: "eslint",
        fault: {
          kind: "module-unloadable",
          path: "C:\\work\\my repo\\team\\runner.ts",
          detail: "no module",
        },
      },
      shown: {
        kind: "engine-invalid",
        engine: "eslint",
        fault: { kind: "module-unloadable", path: "team/runner.ts", detail: "no module" },
      },
    },
    {
      failure: {
        kind: "file-malformed",
        path: "C:\\work\\my repo\\disciplines.json",
        detail: { kind: "unconverted", text: "x" },
      },
      shown: {
        kind: "file-malformed",
        path: "disciplines.json",
        detail: { kind: "unconverted", text: "x" },
      },
    },
    {
      failure: {
        kind: "unsupported-version",
        path: "C:\\work\\my repo\\discipline-exceptions.json",
        found: 2,
      },
      shown: { kind: "unsupported-version", path: "discipline-exceptions.json", found: 2 },
    },
    {
      failure: { kind: "rule-set-not-upgraded", path: "C:\\work\\my repo\\team\\rules" },
      shown: { kind: "rule-set-not-upgraded", path: "team/rules" },
    },
    {
      failure: {
        kind: "rule-set-half-upgraded",
        path: "C:\\work\\my repo\\team\\rules",
        files: ["C:\\work\\my repo\\team\\rules\\TM-1\\README.md"],
      },
      shown: {
        kind: "rule-set-half-upgraded",
        path: "team/rules",
        files: ["team/rules/TM-1/README.md"],
      },
    },
    {
      failure: {
        kind: "item-facts-in-page",
        path: "C:\\work\\my repo\\team\\rules\\one-owner.md",
      },
      shown: { kind: "item-facts-in-page", path: "team/rules/one-owner.md" },
    },
    {
      failure: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "C:\\work" },
        },
      },
      shown: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "C:\\work" },
        },
      },
    },
  ] as const)(
    "shows the paths of a $failure.kind failure as the report shows paths",
    ({ failure, shown }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");

      const shownFailure = mapFailureToShown({
        failure,
        path: WINDOWS,
        repoRoot: repoRoot.value,
        link: UNLINKED,
      });

      expect(shownFailure).toEqual(shown);
    },
  );

  it("shows the path of an invalid rule set, and its fault as it is", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const ruleSet = createRuleSetName("team");
    assert(ruleSet.outcome === "ok");

    const shownFailure = mapFailureToShown({
      failure: {
        kind: "rule-set-invalid",
        path: "C:\\work\\my repo\\team\\rules",
        fault: { kind: "folder-unresolvable", ruleSet: ruleSet.value },
      },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      kind: "rule-set-invalid",
      path: "team/rules",
      fault: { kind: "folder-unresolvable", ruleSet: ruleSet.value },
    });
  });

  it("shows the paths every failure of an engine failure names", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownFailure = mapFailureToShown({
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          {
            kind: "toolchain-shadowed",
            packageName: "eslint",
            location: "C:\\work\\my repo\\node_modules\\@hailstails\\hone\\node_modules\\eslint",
            installRoot: "C:\\work\\my repo\\node_modules\\@hailstails\\hone",
          },
        ],
      },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      kind: "engine-failed",
      engine: "eslint",
      failures: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
        {
          kind: "toolchain-shadowed",
          packageName: "eslint",
          location: "node_modules/@hailstails/hone/node_modules/eslint",
          installRoot: "node_modules/@hailstails/hone",
        },
      ],
    });
  });

  it("leaves an untracked convention folder and its settings file as they are", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const paths = { folder: "packages/gone", settingsFile: "config/hone.config.json" };
    assert(areRepoPaths(paths));

    const shownFailure = mapFailureToShown({
      failure: { kind: "convention-folder-untracked", key: "casing", ...paths },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      kind: "convention-folder-untracked",
      key: "casing",
      folder: "packages/gone",
      settingsFile: "config/hone.config.json",
    });
  });

  it("leaves an excluded vendored folder and its exclude entry as they are", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const paths = { folder: "vendor/sdk", exclude: "vendor" };
    assert(areRepoPaths(paths));
    const address = "edit-inside-vendored-code#vendored-changes";

    const shownFailure = mapRunLoadFailureToShown({
      failure: {
        context: "settings",
        failure: { kind: "vendored-folder-excluded", address, ...paths },
      },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      context: "settings",
      failure: {
        kind: "vendored-folder-excluded",
        address,
        folder: "vendor/sdk",
        exclude: "vendor",
      },
    });
  });

  it("leaves an engine failure's repository path as it is", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const unreadable = createRepoPath("src/a.ts");
    assert(unreadable.outcome === "ok");
    const failure = {
      kind: "engine-failed",
      engine: "walker",
      failures: [{ kind: "file-unreadable", file: unreadable.value, detail: "EACCES" }],
    } as const;

    const shownFailure = mapFailureToShown({
      failure,
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual(failure);
  });
});

describe("mapRunLoadFailureToShown", () => {
  it.each([
    {
      failure: {
        context: "files",
        failure: {
          kind: "unsupported-version",
          path: "C:\\work\\my repo\\hone.config.json",
          found: 9,
        },
      },
      shown: {
        context: "files",
        failure: { kind: "unsupported-version", path: "hone.config.json", found: 9 },
      },
    },
    {
      failure: {
        context: "files",
        failure: {
          kind: "file-unreadable",
          path: "C:\\work\\my repo\\hone.config.json",
          detail: "EACCES",
        },
      },
      shown: {
        context: "files",
        failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
      },
    },
    {
      failure: {
        context: "files",
        failure: {
          kind: "file-malformed",
          path: "C:\\work\\my repo\\hone.config.json",
          detail: { kind: "unconverted", text: "x" },
        },
      },
      shown: {
        context: "files",
        failure: {
          kind: "file-malformed",
          path: "hone.config.json",
          detail: { kind: "unconverted", text: "x" },
        },
      },
    },
    {
      failure: {
        context: "files",
        failure: {
          kind: "file-unwritable",
          path: "C:\\work\\my repo\\hone.eslint.mjs",
          detail: "EACCES",
        },
      },
      shown: {
        context: "files",
        failure: { kind: "file-unwritable", path: "hone.eslint.mjs", detail: "EACCES" },
      },
    },
    {
      failure: {
        context: "files",
        failure: { kind: "symptom-catalogue-absent", path: "C:\\work\\my repo\\rules" },
      },
      shown: { context: "files", failure: { kind: "symptom-catalogue-absent", path: "rules" } },
    },
    {
      failure: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "C:\\work\\my repo\\rules",
          reason: {
            reason: "unreadable",
            failure: {
              kind: "file-unreadable",
              path: "C:\\work\\my repo\\rules\\catalogue.json",
              detail: "EACCES",
            },
          },
        },
      },
      shown: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "rules",
          reason: {
            reason: "unreadable",
            failure: { kind: "file-unreadable", path: "rules/catalogue.json", detail: "EACCES" },
          },
        },
      },
    },
    {
      failure: {
        context: "engines",
        failure: {
          kind: "engine-invalid",
          engine: "eslint",
          fault: {
            kind: "module-unloadable",
            path: "C:\\work\\my repo\\team\\runner.ts",
            detail: "no module",
          },
        },
      },
      shown: {
        context: "engines",
        failure: {
          kind: "engine-invalid",
          engine: "eslint",
          fault: { kind: "module-unloadable", path: "team/runner.ts", detail: "no module" },
        },
      },
    },
    {
      failure: {
        context: "rule-sets",
        failure: { kind: "rule-set-not-upgraded", path: "C:\\work\\my repo\\team\\rules" },
      },
      shown: {
        context: "rule-sets",
        failure: { kind: "rule-set-not-upgraded", path: "team/rules" },
      },
    },
    {
      failure: {
        context: "files",
        failure: {
          kind: "item-facts-in-page",
          path: "C:\\work\\my repo\\team\\rules\\one-owner.md",
        },
      },
      shown: {
        context: "files",
        failure: { kind: "item-facts-in-page", path: "team/rules/one-owner.md" },
      },
    },
    {
      failure: {
        context: "rule-sets",
        failure: {
          kind: "rule-set-half-upgraded",
          path: "C:\\work\\my repo\\team\\rules",
          files: ["C:\\work\\my repo\\team\\rules\\TM-1\\README.md"],
        },
      },
      shown: {
        context: "rule-sets",
        failure: {
          kind: "rule-set-half-upgraded",
          path: "team/rules",
          files: ["team/rules/TM-1/README.md"],
        },
      },
    },
    {
      failure: {
        context: "settings",
        failure: {
          kind: "upgrade-needed",
          path: "C:\\work\\my repo\\hone.config.json",
          outdated: "layers-object-form",
        },
      },
      shown: {
        context: "settings",
        failure: {
          kind: "upgrade-needed",
          path: "hone.config.json",
          outdated: "layers-object-form",
        },
      },
    },
    {
      failure: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "C:\\work\\my repo\\rules\\catalogue.json",
          reason: { reason: "absent" },
        },
      },
      shown: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "rules/catalogue.json",
          reason: { reason: "absent" },
        },
      },
    },
    {
      failure: {
        context: "settings",
        failure: { kind: "config-absent", repo: "C:\\work\\my repo" },
      },
      shown: {
        context: "settings",
        failure: { kind: "config-absent", repo: "C:\\work\\my repo" },
      },
    },
    {
      failure: {
        context: "engines",
        failure: { kind: "engine-missing", engine: "oxlint" },
      },
      shown: {
        context: "engines",
        failure: { kind: "engine-missing", engine: "oxlint" },
      },
    },
  ] as const)(
    "shows the paths of a $failure.context $failure.failure.kind failure",
    ({ failure, shown }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");

      const shownFailure = mapRunLoadFailureToShown({
        failure,
        path: WINDOWS,
        repoRoot: repoRoot.value,
        link: UNLINKED,
      });

      expect(shownFailure).toEqual(shown);
    },
  );

  it("shows the path of a run's invalid rule set, and its fault as it is", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const ruleSet = createRuleSetName("team");
    assert(ruleSet.outcome === "ok");

    const shownFailure = mapRunLoadFailureToShown({
      failure: {
        context: "rule-sets",
        failure: {
          kind: "rule-set-invalid",
          path: "C:\\work\\my repo\\team\\rules",
          fault: { kind: "folder-unresolvable", ruleSet: ruleSet.value },
        },
      },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      context: "rule-sets",
      failure: {
        kind: "rule-set-invalid",
        path: "team/rules",
        fault: { kind: "folder-unresolvable", ruleSet: ruleSet.value },
      },
    });
  });

  it("shows the paths every failure of an engine's run names", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownFailure = mapRunLoadFailureToShown({
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            {
              kind: "pieces-on-old-entry",
              pieceRoots: ["C:\\work\\my repo\\team\\pieces\\loops"],
            },
            {
              kind: "toolchain-shadowed",
              packageName: "eslint",
              location: "C:\\work\\my repo\\node_modules\\eslint",
              installRoot: "C:\\work\\my repo\\node_modules\\@hailstails\\hone",
            },
          ],
        },
      },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          { kind: "pieces-on-old-entry", pieceRoots: ["team/pieces/loops"] },
          {
            kind: "toolchain-shadowed",
            packageName: "eslint",
            location: "node_modules/eslint",
            installRoot: "node_modules/@hailstails/hone",
          },
        ],
      },
    });
  });
});
