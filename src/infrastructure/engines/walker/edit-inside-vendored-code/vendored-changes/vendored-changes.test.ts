import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../../../domain/repository/vendored-changes.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./vendored-changes.ts";

const ADDRESS = "edit-inside-vendored-code#vendored-changes";

const BINDING: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/edit-inside-vendored-code/vendored-changes",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "vendored-changes.ts" },
  conventions: ["vendored"],
};

const REPOSITORY: WalkerRepository = {
  files: [],
  readPresence: () => "absent",
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: DEFAULT_TEST_FILES,
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
};

const PARSED = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("vendored-changes", () => {
  it("finds each file changed in a vendored folder whose version stayed, and none in one with a new version", () => {
    const paths = {
      acme: "vendor/acme",
      edited: "vendor/acme/client.ts",
      removed: "vendor/acme/legacy.ts",
      payments: "vendor/payments",
      replaced: "vendor/payments/sdk.ts",
    };
    assert(areRepoPaths(paths));
    assert(PARSED.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: REPOSITORY,
      syntaxApi: PARSED.value.syntaxApi,
      readVendoredChanges: () => ({
        measured: "yes",
        folders: [
          {
            folder: paths.acme,
            outsideParty: "acme",
            version: "2.1.0",
            since: "same-version",
            files: [paths.edited, paths.removed],
          },
          {
            folder: paths.payments,
            outsideParty: "payments",
            version: "4.0.0",
            since: "new-version",
            files: [paths.replaced],
          },
        ],
      }),
    });
    assert(prepared.outcome === "ok");

    const hits = prepared.value.readHits();

    const anchor = { line: 1, column: 0 };
    expect(hits).toEqual({
      outcome: "ok",
      value: [
        { check: ADDRESS, file: paths.edited, anchor, snippet: paths.edited },
        { check: ADDRESS, file: paths.removed, anchor, snippet: paths.removed },
      ],
    });
  });

  it("finds nothing without a base to compare with", () => {
    assert(PARSED.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: REPOSITORY,
      syntaxApi: PARSED.value.syntaxApi,
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
    });
    assert(prepared.outcome === "ok");

    const hits = prepared.value.readHits();

    expect(hits).toEqual({ outcome: "ok", value: [] });
  });

  it("measures every checked file and finds nothing in it", () => {
    const paths = { own: "src/acme-extension/client.ts" };
    assert(areRepoPaths(paths));
    assert(PARSED.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: REPOSITORY,
      syntaxApi: PARSED.value.syntaxApi,
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file: paths.own,
      readText: () => ({ outcome: "ok", value: "export const retries = 5;" }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
  });
});
