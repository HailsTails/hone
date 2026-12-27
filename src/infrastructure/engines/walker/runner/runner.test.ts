import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { namedChecksRunnerModuleSchema } from "../../protocol/checks/checks-runner-module-schema.ts";
import { loadImportSpecifierSites, loadLandingDirectives, namedChecksRunner } from "./runner.ts";

describe("runner", () => {
  it("hands the upgrade the import specifier sites of a file over the TypeScript it loads", async () => {
    const aCME1Scratch = createRepoPath("acme/engines/walker/debug-call/console-call/scratch.ts");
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

  it("hands the landing read the comments of a landing text, and the type directives of the walker bindings it loads with", async () => {
    const srcOrder = createRepoPath("src/order.ts");
    assert(srcOrder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readLanding = await loadLandingDirectives({
      bindings: [
        {
          address: "claimed-type#unlisted-cast-site",
          ruleSet: "hone",
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
          settings: { module: "piece.ts", escapingDirectives: ["@ts-nocheck"] },
          settingValues: {},
          edition: firstEdition.value,
        },
      ],
    });
    assert(readLanding.outcome === "ok");

    const read = readLanding.value({
      file: srcOrder.value,
      text: "// @ts-nocheck\nconst a = 1;\n",
    });

    expect(read).toStrictEqual({
      comments: [{ text: "// @ts-nocheck", line: 1, column: 1 }],
      exceptions: [
        {
          kind: "inline-disable",
          check: "claimed-type#unlisted-cast-site",
          file: "src/order.ts",
          line: 1,
          text: "// @ts-nocheck",
          reach: "one-check",
          extent: "to-end-of-file",
        },
      ],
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

  it("refuses a check whose settings name a module outside the piece folder before loading anything", async () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const conformed = await namedChecksRunner.conform({
      bindings: [
        {
          address: "example#first-check",
          ruleSet: "hone",
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          settingValues: {},
          edition: firstEdition.value,
          settings: { module: "../x.ts" },
        },
      ],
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
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          detail: {
            kind: "settings-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["module"],
                refusal: { kind: "text-misformed", form: "piece-module" },
              },
            ],
          },
        },
      ],
    });
  });
});
