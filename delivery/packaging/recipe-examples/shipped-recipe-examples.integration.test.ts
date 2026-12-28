import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../src/domain/repository/repo-path.ts";
import { absolutePathSchema } from "../../../src/infrastructure/content-files/absolute-path.ts";
import { readBoundCatalogue } from "../../../src/infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { namedChecksRunner as eslint } from "../../../src/infrastructure/engines/eslint/runner/runner.ts";
import { namedChecksRunner as oxlint } from "../../../src/infrastructure/engines/oxlint/runner/runner.ts";
import { namedChecksRunner as review } from "../../../src/infrastructure/engines/review/runner/runner.ts";
import { namedChecksRunner as walker } from "../../../src/infrastructure/engines/walker/runner/runner.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createDefaultDirectoryPort } from "../../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { readVersionOneAdditions } from "../../../src/infrastructure/upgrade/version-one-clauses/version-one-additions.ts";
import { createBlockFlagsPort } from "./block-flags.ts";
import { createDefaultTypeErrorsPort } from "./block-type-errors.ts";
import { readCheckBindings } from "./check-bindings.ts";
import { readExamplePages } from "./example-pages.ts";
import { findExampleRefusals } from "./example-refusals.ts";
import {
  createConfigFlagsPort,
  createDefaultFlaggedFormsSource,
  createFlaggedFormsPort,
} from "./flagged-forms.ts";
import { readListedPieces } from "./piece-listing.ts";

describe("the examples on this repository's recipe pages", () => {
  it("answer every form of every check, each before block is flagged with the form it answers, and each after block compiles and is flagged by no check", async () => {
    const directory = createDefaultDirectoryPort({});
    const fileText = createDefaultFileTextPort({});
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", "..", ".."] }),
    );
    const holding = readBoundCatalogue({
      readAdditions: readVersionOneAdditions,
      ruleSet: "hone",
      inheritedRecordKinds: [],
      directory,
      fileText,
      path,
      ruleSetRoot: repoRoot,
      installRoot: repoRoot,
    });
    assert(holding.outcome === "ok", "the shipped catalogue reads");
    assert(holding.value.held === "catalogue", "the shipped catalogue is present");
    const { checks, recipes } = holding.value.catalogue;
    const parse = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: repoRoot, installForm: "source" }),
    });
    assert(parse.outcome === "ok", "the typescript line loads from the development install");
    const bindings = readCheckBindings({ checks, repoRoot, fileText, path });
    assert(bindings.outcome === "ok", "the pieces of the checks read");

    const pieces = readListedPieces({ repoRoot, directory, fileText, path });
    assert(pieces.outcome === "ok", "the piece files list");
    const blockFile = createRepoPath("recipe-example.test.ts");
    assert(blockFile.outcome === "ok");

    const flaggedSource = createDefaultFlaggedFormsSource({
      parse: parse.value,
      blockFile: blockFile.value,
      repoRoot,
      fileText,
      path,
    });

    const refusals = await findExampleRefusals({
      checks,
      pieces: pieces.value,
      bindings: bindings.value,
      pages: readExamplePages({ recipes, fileText }),
      typeErrors: createDefaultTypeErrorsPort({ syntaxApi: parse.value.syntaxApi, repoRoot }),
      flags: createBlockFlagsPort({
        runners: { walker, eslint, oxlint, review },
        blockFile: blockFile.value,
      }),
      configFlags: createConfigFlagsPort(flaggedSource),
      flaggedForms: createFlaggedFormsPort(flaggedSource),
    });

    expect(refusals).toEqual([]);
  });
});
