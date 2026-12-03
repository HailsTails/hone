import { assert, describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import {
  defaultTypeScriptPeers,
  type TypeScriptPeers,
} from "../../engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createImportsRewriterOf } from "./imports-rewriter.ts";

describe("createImportsRewriterOf", () => {
  it("hands back an import rewriter over the TypeScript it loads", async () => {
    const importsRewriterOf = createImportsRewriterOf({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../..`,
        installForm: "source",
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

  it("gives TypeScript that cannot be located as the walker's load failure", async () => {
    const peers: TypeScriptPeers = {
      location: {
        installRoot: "/install",
        installForm: "source",
        locate: () => ({
          outcome: "failed",
          error: { kind: "not-a-file-url", url: "node:typescript", detail: "not a file URL" },
        }),
      },
      modules: { typescript: () => import("typescript") },
    };
    const importsRewriterOf = createImportsRewriterOf({
      peers,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    const rewriter = await importsRewriterOf();

    expect(rewriter).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failure: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "typescript",
              peer: "required",
              supported: ">=4.8.4 <7.0.0",
              found: "unloadable: node:typescript (not a file URL)",
            },
          ],
        },
      },
    });
  });
});
