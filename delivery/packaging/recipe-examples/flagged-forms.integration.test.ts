import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../src/domain/repository/repo-path.ts";
import { absolutePathSchema } from "../../../src/infrastructure/content-files/absolute-path.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { readCheckBindings } from "./check-bindings.ts";
import {
  createConfigFlagsPort,
  createDefaultFlaggedFormsSource,
  createFlaggedFormsPort,
} from "./flagged-forms.ts";

describe("createDefaultFlaggedFormsPort, over the real walker", () => {
  it("names the forms the check's newest edition flags in a block, and no other check's", async () => {
    const fileText = createDefaultFileTextPort({});
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", "..", ".."] }),
    );
    const parse = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: repoRoot, installForm: "source" }),
    });
    assert(parse.outcome === "ok", "the typescript line loads from the development install");
    const bindings = readCheckBindings({
      checks: [
        {
          name: "test-body",
          symptom: { name: "branch-in-a-test" },
          engines: [{ name: "walker" }],
        },
        { name: "test-body", symptom: { name: "rebinding" }, engines: [{ name: "walker" }] },
      ],
      repoRoot,
      fileText,
      path,
    });
    assert(bindings.outcome === "ok", "the pieces of the checks read");
    const blockFile = createRepoPath("recipe-example.test.ts");
    assert(blockFile.outcome === "ok");
    const flaggedForms = createFlaggedFormsPort(
      createDefaultFlaggedFormsSource({
        parse: parse.value,
        blockFile: blockFile.value,
        repoRoot,
        fileText,
        path,
      }),
    );

    const named = await flaggedForms.read({
      block: {
        kind: "typescript",
        source:
          "declare const a: boolean;\nlet b = a && a;\nif (b) {\n  expect(b).toBe(true);\n}\n",
      },
      check: "branch-in-a-test#test-body",
      bindings: bindings.value,
    });

    expect(named).toEqual({ outcome: "ok", value: ["a-short-circuit", "branching-with-if"] });
  });

  it("judges the block under the file name it is handed, naming no test-body form for a block file that is not a test", async () => {
    const fileText = createDefaultFileTextPort({});
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", "..", ".."] }),
    );
    const parse = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: repoRoot, installForm: "source" }),
    });
    assert(parse.outcome === "ok");
    const bindings = readCheckBindings({
      checks: [
        { name: "test-body", symptom: { name: "branch-in-a-test" }, engines: [{ name: "walker" }] },
      ],
      repoRoot,
      fileText,
      path,
    });
    assert(bindings.outcome === "ok");
    const blockFile = createRepoPath("examples/block.ts");
    assert(blockFile.outcome === "ok");
    const flaggedForms = createFlaggedFormsPort(
      createDefaultFlaggedFormsSource({
        parse: parse.value,
        blockFile: blockFile.value,
        repoRoot,
        fileText,
        path,
      }),
    );

    const named = await flaggedForms.read({
      block: {
        kind: "typescript",
        source: "declare const a: boolean;\nif (a) {\n  expect(a).toBe(true);\n}\n",
      },
      check: "branch-in-a-test#test-body",
      bindings: bindings.value,
    });

    expect(named).toEqual({ outcome: "ok", value: [] });
  });

  it("names the unresolved reference a tsconfig block's missing reference holds", async () => {
    const fileText = createDefaultFileTextPort({});
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", "..", ".."] }),
    );
    const parse = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: repoRoot, installForm: "source" }),
    });
    assert(parse.outcome === "ok");
    const bindings = readCheckBindings({
      checks: [
        { name: "strict", symptom: { name: "strictness-weakened" }, engines: [{ name: "walker" }] },
      ],
      repoRoot,
      fileText,
      path,
    });
    assert(bindings.outcome === "ok");
    const blockFile = createRepoPath("recipe-example.test.ts");
    const rootConfig = createRepoPath("recipe-example/tsconfig.json");
    assert(blockFile.outcome === "ok");
    assert(rootConfig.outcome === "ok");

    const named = await createFlaggedFormsPort(
      createDefaultFlaggedFormsSource({
        parse: parse.value,
        blockFile: blockFile.value,
        repoRoot,
        fileText,
        path,
      }),
    ).read({
      block: {
        kind: "configs",
        files: [
          {
            file: rootConfig.value,
            text: '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }\n',
          },
        ],
      },
      check: "strictness-weakened#strict",
      bindings: bindings.value,
    });

    expect(named).toEqual({ outcome: "ok", value: ["unresolved-reference"] });
  });

  it("flags no check on a tsconfig block whose reference resolves to the next file of the block", async () => {
    const fileText = createDefaultFileTextPort({});
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", "..", ".."] }),
    );
    const parse = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: repoRoot, installForm: "source" }),
    });
    assert(parse.outcome === "ok");
    const bindings = readCheckBindings({
      checks: [
        { name: "strict", symptom: { name: "strictness-weakened" }, engines: [{ name: "walker" }] },
      ],
      repoRoot,
      fileText,
      path,
    });
    assert(bindings.outcome === "ok");
    const blockFile = createRepoPath("recipe-example.test.ts");
    const rootConfig = createRepoPath("recipe-example/tsconfig.json");
    const appConfig = createRepoPath("recipe-example/tsconfig.app.json");
    assert(blockFile.outcome === "ok");
    assert(rootConfig.outcome === "ok");
    assert(appConfig.outcome === "ok");
    const resolving = {
      recipe: "shared-strict-base-config",
      example: "a-missing-reference",
      position: 1,
      files: [
        {
          file: rootConfig.value,
          text: '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }\n',
        },
        { file: appConfig.value, text: '{ "files": [] }\n' },
      ],
    } as const;

    const flagged = await createConfigFlagsPort(
      createDefaultFlaggedFormsSource({
        parse: parse.value,
        blockFile: blockFile.value,
        repoRoot,
        fileText,
        path,
      }),
    ).read({ blocks: [resolving], bindings: bindings.value });

    expect(flagged).toEqual({ outcome: "ok", value: [] });
  });
});
