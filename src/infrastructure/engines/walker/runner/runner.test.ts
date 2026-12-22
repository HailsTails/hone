import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { namedChecksRunnerModuleSchema } from "../../protocol/checks/checks-runner-module-schema.ts";
import { loadImportSpecifierSites, loadLandingDirectives, namedChecksRunner } from "./runner.ts";

describe("runner", () => {
  it("hands the upgrade the import specifier sites of a file over the TypeScript it loads", async () => {
    const aCME1Scratch = createRepoPath("acme/mechanisms/audit/ACME-1/scratch.ts");
    assert(aCME1Scratch.outcome === "ok");
    const readSites = await loadImportSpecifierSites();
    assert(readSites.outcome === "ok");

    const sites = readSites.value({
      file: aCME1Scratch.value,
      text: 'import { names } from "./names.ts";\n',
    });

    expect(sites).toStrictEqual([
      { site: "literal", text: "./names.ts", start: 23, end: 33, line: 1 },
    ]);
  });

  it("hands the landing read the comments of a landing text over the TypeScript it loads", async () => {
    const srcOrder = createRepoPath("src/order.ts");
    assert(srcOrder.outcome === "ok");
    const readLanding = await loadLandingDirectives();
    assert(readLanding.outcome === "ok");

    const read = readLanding.value({
      file: srcOrder.value,
      text: "// first\nconst a = 1;\n",
      bindings: [],
    });

    expect(read).toStrictEqual({
      comments: [{ text: "// first", line: 1, column: 1 }],
      exceptions: [],
    });
  });

  it("is a named runner module core accepts", () => {
    const parsed = namedChecksRunnerModuleSchema.safeParse(namedChecksRunner);

    expect(parsed).toEqual({
      success: true,
      data: {
        projectedKinds: ["inline-disable"],
        fileScope: "tracked",
        run: expect.any(Function),
        conform: expect.any(Function),
        project: expect.any(Function),
      },
    });
  });

  it("refuses a clause whose settings name a module outside the piece folder before loading anything", async () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const conformed = await namedChecksRunner.conform({
      binding: {
        address: "example#first-check",
        ruleSet: "hone",
        engine: "walker",
        anchor: { kind: "file" },
        pieceRoot: "/install/mechanisms/audit/XX-1",
        checkSettings: {},
        edition: firstEdition.value,
        settings: { module: "../x.ts" },
      },
      cases: [
        {
          name: "one line",
          fileName: srcA.value,
          source: "const a = 1;\n",
          expectedLines: [],
        },
      ],
    });

    expect(conformed).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: "/install/mechanisms/audit/XX-1",
          detail: expect.any(String),
        },
      ],
    });
  });
});
