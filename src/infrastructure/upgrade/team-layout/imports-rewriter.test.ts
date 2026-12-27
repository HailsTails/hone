import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createImportsRewriterOf } from "./imports-rewriter.ts";

describe("createImportsRewriterOf", () => {
  it("hands back an import rewriter over the import specifier sites it loads", async () => {
    const paths = everyOk({
      entries: [
        "acme/mechanisms/audit/ACME-1/scratch.ts",
        "acme/engines/walker/scratch-file/scratch-files/scratch.ts",
        "acme/mechanisms/audit/ACME-1",
        "acme/mechanisms/audit/ACME-1/names.ts",
        "acme/engines/walker/scratch-file/draft-files/names.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, movedTo, folder, namesFile, movedNamesFile] = paths.value;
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
      file,
      movedTo,
      folder,
      moved: new Map([[namesFile, movedNamesFile]]),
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
          kind: "runner-failed",
          mechanism: "walker",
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
        kind: "runner-failed",
        mechanism: "walker",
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
