import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "./package-link.ts";
import { mapFailureToShown, mapRunLoadFailureToShown } from "./shown-failure.ts";

const WINDOWS = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\work" });

const REPO_ROOT = "C:\\work\\my repo";

const STORE_ROOT =
  "C:\\work\\my repo\\node_modules\\.pnpm\\@hailstails+hone@1.0.0\\node_modules\\@hailstails\\hone";

const LINKED = {
  kind: "linked",
  linkRoot: "C:\\work\\my repo\\node_modules\\@hailstails\\hone",
} as const;

describe("mapFailureToShown", () => {
  it.each([
    {
      failure: {
        kind: "why-chains-required",
        path: "C:\\work\\my repo\\hone-records\\exceptions.json",
      },
      shown: { kind: "why-chains-required", path: "hone-records/exceptions.json" },
    },
    {
      failure: {
        kind: "records-unsplittable",
        path: "C:\\work\\my repo\\hone-records\\exceptions.json",
        fault: { kind: "keys-without-place", keys: ["loops"] },
      },
      shown: {
        kind: "records-unsplittable",
        path: "hone-records/exceptions.json",
        fault: { kind: "keys-without-place", keys: ["loops"] },
      },
    },
    {
      failure: {
        kind: "records-in-both-layouts",
        path: "C:\\work\\my repo\\hone-records\\exceptions.json",
        folder: "C:\\work\\my repo\\hone-records\\debt",
      },
      shown: {
        kind: "records-in-both-layouts",
        path: "hone-records/exceptions.json",
        folder: "hone-records/debt",
      },
    },
    {
      failure: {
        kind: "runner-invalid",
        mechanism: "eslint",
        fault: {
          kind: "module-unloadable",
          path: "C:\\work\\my repo\\team\\runner.ts",
          detail: "no module",
        },
      },
      shown: {
        kind: "runner-invalid",
        mechanism: "eslint",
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
      failure: {
        kind: "rule-set-invalid",
        path: "C:\\work\\my repo\\team\\rules\\TM-1\\discipline.json",
        fault: { kind: "unconverted", text: "x" },
      },
      shown: {
        kind: "rule-set-invalid",
        path: "team/rules/TM-1/discipline.json",
        fault: { kind: "unconverted", text: "x" },
      },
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

  it("shows the paths every failure of a runner failure names", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownFailure = mapFailureToShown({
      failure: {
        kind: "runner-failed",
        mechanism: "eslint",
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
      kind: "runner-failed",
      mechanism: "eslint",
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

  it("shows the paths a runner failure names", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownFailure = mapFailureToShown({
      failure: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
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
      kind: "runner-failed",
      mechanism: "eslint",
      failures: [
        {
          kind: "toolchain-shadowed",
          packageName: "eslint",
          location: "node_modules/@hailstails/hone/node_modules/eslint",
          installRoot: "node_modules/@hailstails/hone",
        },
      ],
    });
  });

  it("shows a piece folder inside the running package through the repository's link", () => {
    const roots = everyOk({
      entries: [REPO_ROOT, STORE_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;

    const shownFailure = mapFailureToShown({
      failure: {
        kind: "runner-failed",
        mechanism: "walker",
        failures: [
          {
            kind: "piece-invalid",
            pieceRoot: `${STORE_ROOT}\\mechanisms\\audit\\CD-15`,
            detail: { kind: "unconverted", text: "x" },
          },
        ],
      },
      path: WINDOWS,
      repoRoot,
      link: { ...LINKED, installRoot },
    });

    expect(shownFailure).toEqual({
      kind: "runner-failed",
      mechanism: "walker",
      failures: [
        {
          kind: "piece-invalid",
          pieceRoot: "node_modules/@hailstails/hone/mechanisms/audit/CD-15",
          detail: { kind: "unconverted", text: "x" },
        },
      ],
    });
  });

  it("shows each piece folder on old walker contract names relative to the repository", () => {
    const roots = everyOk({
      entries: [REPO_ROOT, STORE_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const failure = {
      kind: "runner-failed",
      mechanism: "walker",
      failures: [
        {
          kind: "pieces-on-old-names",
          pieces: [
            {
              pieceRoot: "C:\\work\\my repo\\rules\\banned-forms",
              renamed: [{ old: "prepare", current: "createPreparedCheck" }],
            },
          ],
        },
      ],
    } as const;

    const shownFailure = mapFailureToShown({
      failure,
      path: WINDOWS,
      repoRoot,
      link: { ...LINKED, installRoot },
    });

    expect(shownFailure).toEqual({
      kind: "runner-failed",
      mechanism: "walker",
      failures: [
        {
          kind: "pieces-on-old-names",
          pieces: [
            {
              pieceRoot: "rules/banned-forms",
              renamed: [{ old: "prepare", current: "createPreparedCheck" }],
            },
          ],
        },
      ],
    });
  });

  it.each([
    {
      failure: {
        kind: "setting-undeclared",
        check: "banned-forms#banned-import",
        settingKind: "text-list",
        setting: "packages",
      },
    },
    {
      failure: {
        kind: "setting-kind-undeclared",
        check: "banned-forms#banned-import",
        settingKind: "pattern-list",
        setting: "packages",
      },
    },
    {
      failure: {
        kind: "setting-kind-unknown",
        check: "banned-forms#banned-import",
        setting: "packages",
      },
    },
  ] as const)(
    "shows the piece folder of a $failure.kind failure relative to the repository",
    ({ failure }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");

      const shownFailure = mapFailureToShown({
        failure: {
          kind: "runner-failed",
          mechanism: "walker",
          failures: [{ ...failure, pieceRoot: "C:\\work\\my repo\\rules\\banned-forms" }],
        },
        path: WINDOWS,
        repoRoot: repoRoot.value,
        link: UNLINKED,
      });

      expect(shownFailure).toEqual({
        kind: "runner-failed",
        mechanism: "walker",
        failures: [{ ...failure, pieceRoot: "rules/banned-forms" }],
      });
    },
  );

  it("shows each piece folder on the old entry relative to the repository", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownFailure = mapFailureToShown({
      failure: {
        kind: "runner-failed",
        mechanism: "walker",
        failures: [
          {
            kind: "pieces-on-old-entry",
            pieceRoots: [
              "C:\\work\\my repo\\rules\\banned-forms",
              "C:\\work\\my repo\\rules\\scratch",
            ],
          },
        ],
      },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      kind: "runner-failed",
      mechanism: "walker",
      failures: [
        { kind: "pieces-on-old-entry", pieceRoots: ["rules/banned-forms", "rules/scratch"] },
      ],
    });
  });

  it("leaves a runner failure's repository path as it is", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const unreadable = createRepoPath("src/a.ts");
    assert(unreadable.outcome === "ok");
    const failure = {
      kind: "runner-failed",
      mechanism: "walker",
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
        context: "shared",
        failure: {
          kind: "unsupported-version",
          path: "C:\\work\\my repo\\hone.config.json",
          found: 9,
        },
      },
      shown: {
        context: "shared",
        failure: { kind: "unsupported-version", path: "hone.config.json", found: 9 },
      },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "rule-set-invalid",
          path: "C:\\work\\my repo\\team\\rules\\TM-1\\discipline.json",
          fault: { kind: "unconverted", text: "x" },
        },
      },
      shown: {
        context: "shared",
        failure: {
          kind: "rule-set-invalid",
          path: "team/rules/TM-1/discipline.json",
          fault: { kind: "unconverted", text: "x" },
        },
      },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "file-unreadable",
          path: "C:\\work\\my repo\\hone.config.json",
          detail: "EACCES",
        },
      },
      shown: {
        context: "shared",
        failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
      },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "file-malformed",
          path: "C:\\work\\my repo\\hone.config.json",
          detail: { kind: "unconverted", text: "x" },
        },
      },
      shown: {
        context: "shared",
        failure: {
          kind: "file-malformed",
          path: "hone.config.json",
          detail: { kind: "unconverted", text: "x" },
        },
      },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "file-unwritable",
          path: "C:\\work\\my repo\\hone.eslint.mjs",
          detail: "EACCES",
        },
      },
      shown: {
        context: "shared",
        failure: { kind: "file-unwritable", path: "hone.eslint.mjs", detail: "EACCES" },
      },
    },
    {
      failure: {
        context: "shared",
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
        context: "shared",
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
        context: "shared",
        failure: { kind: "rule-set-not-upgraded", path: "C:\\work\\my repo\\team\\rules" },
      },
      shown: { context: "shared", failure: { kind: "rule-set-not-upgraded", path: "team/rules" } },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "item-facts-in-page",
          path: "C:\\work\\my repo\\team\\rules\\one-owner.md",
        },
      },
      shown: {
        context: "shared",
        failure: { kind: "item-facts-in-page", path: "team/rules/one-owner.md" },
      },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "rule-set-half-upgraded",
          path: "C:\\work\\my repo\\team\\rules",
          files: ["C:\\work\\my repo\\team\\rules\\TM-1\\README.md"],
        },
      },
      shown: {
        context: "shared",
        failure: {
          kind: "rule-set-half-upgraded",
          path: "team/rules",
          files: ["team/rules/TM-1/README.md"],
        },
      },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "upgrade-needed",
          path: "C:\\work\\my repo\\hone.config.json",
          outdated: "layers-object-form",
        },
      },
      shown: {
        context: "shared",
        failure: {
          kind: "upgrade-needed",
          path: "hone.config.json",
          outdated: "layers-object-form",
        },
      },
    },
    {
      failure: {
        context: "shared",
        failure: {
          kind: "catalogue-not-read",
          path: "C:\\work\\my repo\\rules\\catalogue.json",
          reason: { reason: "absent" },
        },
      },
      shown: {
        context: "shared",
        failure: {
          kind: "catalogue-not-read",
          path: "rules/catalogue.json",
          reason: { reason: "absent" },
        },
      },
    },
    {
      failure: {
        context: "shared",
        failure: { kind: "config-absent", repo: "C:\\work\\my repo" },
      },
      shown: {
        context: "shared",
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
