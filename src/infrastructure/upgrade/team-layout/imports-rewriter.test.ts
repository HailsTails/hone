import { assert, describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createImportsRewriterOf } from "./imports-rewriter.ts";

describe("createImportsRewriterOf", () => {
  it("hands back an import rewriter over the import specifier sites it loads", async () => {
    const importsRewriterOf = createImportsRewriterOf({
      loadSites: async () => ({
        outcome: "ok",
        value: () => [{ site: "literal", text: "./names.ts", start: 23, end: 33, line: 1 }],
      }),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    const rewriter = await importsRewriterOf();

    assert(rewriter.outcome === "ok");
    expect(
      rewriter.value({
        text: 'import { names } from "./names.ts";\n',
        file: repoPathOf("acme/mechanisms/audit/ACME-1/scratch.ts"),
        movedTo: repoPathOf("acme/engines/walker/scratch-file/scratch-files/scratch.ts"),
        folder: repoPathOf("acme/mechanisms/audit/ACME-1"),
        moved: new Map([
          [
            repoPathOf("acme/mechanisms/audit/ACME-1/names.ts"),
            repoPathOf("acme/engines/walker/scratch-file/draft-files/names.ts"),
          ],
        ]),
      }),
    ).toStrictEqual({ outcome: "ok", value: 'import { names } from "../draft-files/names.ts";\n' });
  });

  it("gives back the sites' load failure", async () => {
    const importsRewriterOf = createImportsRewriterOf({
      loadSites: async () => ({
        outcome: "failed",
        error: {
          kind: "runner-failed",
          mechanism: "walker",
          failure: { kind: "runner-invalid-output", detail: "typescript could not be loaded" },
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
        failure: { kind: "runner-invalid-output", detail: "typescript could not be loaded" },
      },
    });
  });
});
