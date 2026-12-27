import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "./package-link.ts";
import { mapModuleFaultToShown, mapRunnerFailuresToShown } from "./shown-runner-failure.ts";

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

describe("mapRunnerFailuresToShown", () => {
  it("shows the piece file and plugin module a tool failure names", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const shown = mapRunnerFailuresToShown({
      failures: [
        {
          kind: "tool-failed",
          detail: {
            kind: "piece-unbuilt",
            pieceFile: "/repo/team/pieces/loops/piece.json",
            fault: {
              kind: "plugin-unloadable",
              path: "/repo/team/acme.eslint-plugin.ts",
              detail: "no module",
            },
          },
        },
        {
          kind: "tool-failed",
          detail: {
            kind: "piece-unreadable",
            pieceFile: "/repo/team/pieces/calls/piece.json",
            detail: "EACCES",
          },
        },
      ],
      path: POSIX,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shown).toEqual([
      {
        kind: "tool-failed",
        detail: {
          kind: "piece-unbuilt",
          pieceFile: "team/pieces/loops/piece.json",
          fault: {
            kind: "plugin-unloadable",
            path: "team/acme.eslint-plugin.ts",
            detail: "no module",
          },
        },
      },
      {
        kind: "tool-failed",
        detail: {
          kind: "piece-unreadable",
          pieceFile: "team/pieces/calls/piece.json",
          detail: "EACCES",
        },
      },
    ]);
  });

  it.each([
    {
      failure: {
        kind: "tool-failed",
        detail: {
          kind: "namespace-plugin-unbuilt",
          namespace: "acme",
          fault: { kind: "plugin-invalid", path: "/repo/team/acme.eslint-plugin.ts", fields: [] },
        },
      },
      shown: {
        kind: "tool-failed",
        detail: {
          kind: "namespace-plugin-unbuilt",
          namespace: "acme",
          fault: { kind: "plugin-invalid", path: "team/acme.eslint-plugin.ts", fields: [] },
        },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: {
          kind: "plugin-source-unimportable",
          namespace: "acme",
          source: "./acme.eslint-plugin.ts",
          importingDirectory: "/repo/team",
        },
      },
      shown: {
        kind: "tool-failed",
        detail: {
          kind: "plugin-source-unimportable",
          namespace: "acme",
          source: "./acme.eslint-plugin.ts",
          importingDirectory: "team",
        },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: { kind: "hone-plugin-unimportable", importingDirectory: "/repo/team" },
      },
      shown: {
        kind: "tool-failed",
        detail: { kind: "hone-plugin-unimportable", importingDirectory: "team" },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: { kind: "namespace-plugin-unimportable", importingDirectory: "/repo/team" },
      },
      shown: {
        kind: "tool-failed",
        detail: { kind: "namespace-plugin-unimportable", importingDirectory: "team" },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: {
          kind: "reused-rules-unimportable",
          reuses: "eslint-plugin-unicorn",
          importingDirectory: "/repo/team",
        },
      },
      shown: {
        kind: "tool-failed",
        detail: {
          kind: "reused-rules-unimportable",
          reuses: "eslint-plugin-unicorn",
          importingDirectory: "team",
        },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: {
          kind: "install-manifest-unreadable",
          manifest: "/repo/node_modules/x/package.json",
          detail: "no such file",
        },
      },
      shown: {
        kind: "tool-failed",
        detail: {
          kind: "install-manifest-unreadable",
          manifest: "node_modules/x/package.json",
          detail: "no such file",
        },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: {
          kind: "install-manifest-unparseable",
          manifest: "/repo/node_modules/x/package.json",
          detail: { kind: "parser-text", parser: "json", text: "unexpected end" },
        },
      },
      shown: {
        kind: "tool-failed",
        detail: {
          kind: "install-manifest-unparseable",
          manifest: "node_modules/x/package.json",
          detail: { kind: "parser-text", parser: "json", text: "unexpected end" },
        },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: { kind: "install-manifest-unnamed", manifest: "/repo/node_modules/x/package.json" },
      },
      shown: {
        kind: "tool-failed",
        detail: { kind: "install-manifest-unnamed", manifest: "node_modules/x/package.json" },
      },
    },
    {
      failure: {
        kind: "piece-invalid",
        pieceRoot: "/repo/team/pieces/loops",
        detail: { kind: "plugin-unloadable", path: "/repo/team/loops.ts", detail: "no module" },
      },
      shown: {
        kind: "piece-invalid",
        pieceRoot: "team/pieces/loops",
        detail: { kind: "plugin-unloadable", path: "team/loops.ts", detail: "no module" },
      },
    },
    {
      failure: { kind: "tool-failed", detail: { kind: "oxlint-finding-unrequested" } },
      shown: { kind: "tool-failed", detail: { kind: "oxlint-finding-unrequested" } },
    },
    {
      failure: {
        kind: "piece-invalid",
        pieceRoot: "/repo/team/pieces/loops",
        detail: {
          kind: "piece-module-unloadable",
          path: "/repo/team/loops.ts",
          detail: "no module",
        },
      },
      shown: {
        kind: "piece-invalid",
        pieceRoot: "team/pieces/loops",
        detail: { kind: "piece-module-unloadable", path: "team/loops.ts", detail: "no module" },
      },
    },
    {
      failure: {
        kind: "tool-failed",
        detail: { kind: "oxlint-config-not-tracked", file: "team/.oxlintrc.json" },
      },
      shown: {
        kind: "tool-failed",
        detail: { kind: "oxlint-config-not-tracked", file: "team/.oxlintrc.json" },
      },
    },
  ] as const)("shows the paths of a $failure.kind $failure.detail.kind", ({ failure, shown }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const shownFailures = mapRunnerFailuresToShown({
      failures: [failure],
      path: POSIX,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailures).toEqual([shown]);
  });

  it.each([
    {
      failure: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/node_modules/@hailstails/hone/node_modules/eslint",
        installRoot: "/repo/node_modules/@hailstails/hone",
      },
      shown: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "node_modules/@hailstails/hone/node_modules/eslint",
        installRoot: "node_modules/@hailstails/hone",
      },
    },
    {
      failure: {
        kind: "setting-undeclared",
        check: "banned-forms#banned-import",
        settingKind: "text-list",
        setting: "packages",
        pieceRoot: "/repo/rules/banned-forms",
      },
      shown: {
        kind: "setting-undeclared",
        check: "banned-forms#banned-import",
        settingKind: "text-list",
        setting: "packages",
        pieceRoot: "rules/banned-forms",
      },
    },
    {
      failure: {
        kind: "setting-kind-undeclared",
        check: "banned-forms#banned-import",
        settingKind: "pattern-list",
        setting: "packages",
        pieceRoot: "/repo/rules/banned-forms",
      },
      shown: {
        kind: "setting-kind-undeclared",
        check: "banned-forms#banned-import",
        settingKind: "pattern-list",
        setting: "packages",
        pieceRoot: "rules/banned-forms",
      },
    },
    {
      failure: {
        kind: "setting-kind-unknown",
        check: "banned-forms#banned-import",
        setting: "packages",
        pieceRoot: "/repo/rules/banned-forms",
      },
      shown: {
        kind: "setting-kind-unknown",
        check: "banned-forms#banned-import",
        setting: "packages",
        pieceRoot: "rules/banned-forms",
      },
    },
    {
      failure: {
        kind: "pieces-on-old-entry",
        pieceRoots: ["/repo/rules/banned-forms", "/repo/rules/scratch"],
      },
      shown: { kind: "pieces-on-old-entry", pieceRoots: ["rules/banned-forms", "rules/scratch"] },
    },
    {
      failure: {
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: "/repo/rules/banned-forms",
            renamed: [{ old: "prepare", current: "createPreparedCheck" }],
          },
        ],
      },
      shown: {
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: "rules/banned-forms",
            renamed: [{ old: "prepare", current: "createPreparedCheck" }],
          },
        ],
      },
    },
    {
      failure: {
        kind: "runner-invalid-output",
        detail: {
          kind: "module-unloadable",
          path: "/repo/vendor/hone/src/infrastructure/engines/eslint/runner/runner.ts",
          detail: "Unexpected token",
        },
      },
      shown: {
        kind: "runner-invalid-output",
        detail: {
          kind: "module-unloadable",
          path: "vendor/hone/src/infrastructure/engines/eslint/runner/runner.ts",
          detail: "Unexpected token",
        },
      },
    },
  ] as const)("shows the paths of a $failure.kind failure", ({ failure, shown }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const shownFailures = mapRunnerFailuresToShown({
      failures: [failure],
      path: POSIX,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailures).toEqual([shown]);
  });

  it("shows the configuration file a team configuration failure names", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath("packages/web/src/a.ts");
    assert(file.outcome === "ok");
    const thrown = { kind: "parser-text", parser: "eslint", text: "Unexpected token" } as const;

    const shownFailures = mapRunnerFailuresToShown({
      failures: [
        {
          kind: "team-config-unloadable",
          detail: {
            kind: "file-config-unloadable",
            file: file.value,
            configFile: "/repo/eslint.config.mjs",
            thrown,
          },
        },
      ],
      path: POSIX,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailures).toEqual([
      {
        kind: "team-config-unloadable",
        detail: {
          kind: "file-config-unloadable",
          file: file.value,
          configFile: "eslint.config.mjs",
          thrown,
        },
      },
    ]);
  });

  it("shows a piece folder inside the running package through the repository's link", () => {
    const roots = {
      repoRoot: "/repo",
      installRoot: "/repo/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
    };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;

    const shownFailures = mapRunnerFailuresToShown({
      failures: [
        {
          kind: "piece-invalid",
          pieceRoot:
            "/repo/node_modules/.pnpm/hone/node_modules/@hailstails/hone/infrastructure/engines/walker",
          detail: { kind: "unconverted", text: "x" },
        },
      ],
      path: POSIX,
      repoRoot,
      link: { kind: "linked", linkRoot: "/repo/node_modules/@hailstails/hone", installRoot },
    });

    expect(shownFailures).toEqual([
      {
        kind: "piece-invalid",
        pieceRoot: "node_modules/@hailstails/hone/infrastructure/engines/walker",
        detail: { kind: "unconverted", text: "x" },
      },
    ]);
  });
});

describe("mapModuleFaultToShown", () => {
  it.each([
    {
      fault: { kind: "module-unloadable", path: "/repo/team/runner.ts", detail: "no module" },
      shown: { kind: "module-unloadable", path: "team/runner.ts", detail: "no module" },
    },
    {
      fault: { kind: "module-refused", fields: [] },
      shown: { kind: "module-refused", fields: [] },
    },
  ] as const)("shows the path of a $fault.kind fault", ({ fault, shown }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const shownFault = mapModuleFaultToShown({
      fault,
      path: POSIX,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFault).toEqual(shown);
  });
});
