import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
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
