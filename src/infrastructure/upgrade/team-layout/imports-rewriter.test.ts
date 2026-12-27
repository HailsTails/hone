import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createImportsRewriterOf } from "./imports-rewriter.ts";

describe("createImportsRewriterOf", () => {
  it("hands back an import rewriter over the import specifier sites it loads", async () => {
    const file = createRepoPath("acme/mechanisms/audit/ACME-1/scratch.ts");
    assert(file.outcome === "ok");
    const movedTo = createRepoPath("acme/engines/walker/scratch-file/scratch-files/scratch.ts");
    assert(movedTo.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/audit/ACME-1");
    assert(folder.outcome === "ok");
    const namesFile = createRepoPath("acme/mechanisms/audit/ACME-1/names.ts");
    assert(namesFile.outcome === "ok");
    const movedNamesFile = createRepoPath("acme/engines/walker/scratch-file/draft-files/names.ts");
    assert(movedNamesFile.outcome === "ok");
    const importsRewriterOf = createImportsRewriterOf({
      loadSites: async () => ({
        outcome: "ok",
        value: () => ({
          outcome: "ok",
          value: [{ site: "literal", text: "./names.ts", start: 23, end: 33, line: 1 }],
        }),
      }),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    const rewriter = await importsRewriterOf();

    assert(rewriter.outcome === "ok");

    const rewritten = rewriter.value({
      text: 'import { names } from "./names.ts";\n',
      file: file.value,
      movedTo: movedTo.value,
      folder: folder.value,
      moved: new Map([[namesFile.value, movedNamesFile.value]]),
    });

    expect(rewritten).toStrictEqual({
      outcome: "ok",
      value: 'import { names } from "../draft-files/names.ts";\n',
    });
  });

  it("gives back the sites' load failure", async () => {
    const importsRewriterOf = createImportsRewriterOf({
      loadSites: async () => ({
        outcome: "failed",
        error: {
          kind: "engine-failed",
          engine: "walker",
          failures: [
            {
              kind: "runner-invalid-output",
              detail: { kind: "call-threw", detail: "typescript could not be loaded" },
            },
          ],
        },
      }),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    const rewriter = await importsRewriterOf();

    expect(rewriter).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: { kind: "call-threw", detail: "typescript could not be loaded" },
          },
        ],
      },
    });
  });
});
