import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "./domain/repository/changed-files.ts";
import { FIRST_EDITION } from "./infrastructure/content-files/edition.ts";
import { observeWalkerFile } from "./infrastructure/engines/walker/runner/observe-walker-file.ts";
import { textsDisk } from "./infrastructure/engines/walker/runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "./infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { repoPathSchema } from "./infrastructure/hone-records-folder/repo-path.ts";
import {
  type CheckBinding,
  type WalkerRepository,
  createConfinedGlobalCallCheck,
  DEFAULT_TEST_FILES,
  isEdition,
  isRuleSetName,
  mapEditionToReach,
  mapFileToFolderScope,
  readCheckSetting,
} from "./walker.ts";

describe("the walker entry's mapFileToFolderScope", () => {
  it("calls a file under a generated folder generated", () => {
    const scope = mapFileToFolderScope({ file: "packages/web/node_modules/astro/styles.css" });

    expect(scope).toBe("generated");
  });

  it("calls a file under the root vendor folder generated", () => {
    const scope = mapFileToFolderScope({ file: "vendor/lib/index.ts" });

    expect(scope).toBe("generated");
  });

  it("calls any other file authored", () => {
    const scope = mapFileToFolderScope({ file: "apps/storefront/src/theme.css" });

    expect(scope).toBe("authored");
  });
});

describe("the walker entry's mapEditionToReach", () => {
  it("reaches a check introduced in an earlier edition", () => {
    const edition = "3";
    assert(isEdition(edition));

    const reach = mapEditionToReach({ edition, introducedIn: "2" });

    expect(reach).toBe("reached");
  });

  it("does not reach a check introduced in a later edition", () => {
    const edition = "2";
    assert(isEdition(edition));

    const reach = mapEditionToReach({ edition, introducedIn: "3" });

    expect(reach).toBe("not-reached");
  });
});

describe("the walker entry's isRuleSetName", () => {
  it("accepts a lowercase name a team gives its rule set", () => {
    const isRuleSet = isRuleSetName("acme-web");

    expect(isRuleSet).toBe(true);
  });

  it("refuses a name that does not start with a lowercase letter", () => {
    const isRuleSet = isRuleSetName("Acme");

    expect(isRuleSet).toBe(false);
  });
});

describe("the walker entry's DEFAULT_TEST_FILES", () => {
  it("counts .test and .spec files as tests, under no folder", () => {
    expect(DEFAULT_TEST_FILES).toEqual({
      suffixes: ["test", "spec"],
      folders: [],
      integrationSuffixes: ["integration"],
    });
  });
});

describe("the walker entry's readCheckSetting", () => {
  it("reads a setting the check declares, as the kind asked for", () => {
    const edition = "1";
    assert(isEdition(edition));
    const binding = {
      address: "untracked-escape#directive-pointers",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/directive-pointers",
      settings: { module: "comments-directives.ts" },
      settingValues: { trackerPatterns: { kind: "pattern-list", value: [/^\(OPS-\d+\)$/u] } },
      edition,
    } as const;

    const read = readCheckSetting({ binding, name: "trackerPatterns", kind: "pattern-list" });

    expect(read).toEqual({ outcome: "ok", value: [/^\(OPS-\d+\)$/u] });
  });
});

it("keeps a team's fixed call and applies extra names only to their binding", async () => {
  const name = "acme";
  assert(isRuleSetName(name));
  const file = repoPathSchema.parse("src/pay.ts");
  const first: CheckBinding = {
    address: "payment-outside-adapter#direct-call",
    ruleSet: { name },
    engine: "walker",
    anchor: { kind: "file" },
    pieceRoot: "/team/engines/walker/payment-outside-adapter/direct-call",
    settings: { module: "calls.ts" },
    edition: FIRST_EDITION,
    settingValues: { extraCalls: { kind: "text-list", value: [] } },
  };
  const second: CheckBinding = {
    ...first,
    address: "billing-outside-adapter#direct-call",
    settingValues: { extraCalls: { kind: "text-list", value: ["charge", "refund", "refund"] } },
  };
  const bindings = [first, second];
  const installRoot = `${import.meta.dirname}/..`;
  const peers = defaultTypeScriptPeers({ installRoot, installForm: "source" });
  const parsed = await loadParsePort({ peers });
  assert(parsed.outcome === "ok");
  const check = createConfinedGlobalCallCheck({ name: "charge", setting: "extraCalls" });
  const repository = {
    files: [file],
    readPresence: () => "present",
    disk: textsDisk({ root: "/repo", texts: {} }),
    testFiles: DEFAULT_TEST_FILES,
    readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  } satisfies WalkerRepository;
  const source = "charge();\nrefund();\nfunction local(charge, refund) { charge(); refund(); }";
  const { syntaxApi } = parsed.value;

  const prepared = check.createPerFileCheck({
    bindings,
    testFiles: repository.testFiles,
    syntaxApi,
  });
  assert(prepared.outcome === "ok");
  const modulePath = `${first.pieceRoot}/calls.ts`;
  const observed = observeWalkerFile({
    file: { file, readText: () => ({ outcome: "ok", value: source }) },
    pieces: [{ modulePath, bindings, check: prepared.value }],
    parse: parsed.value,
    escapes: [],
  });

  assert(observed.outcome === "ok");
  expect(observed.value.hits).toEqual([
    { file, check: first.address, anchor: { line: 1, column: 0 }, snippet: "charge" },
    { file, check: second.address, anchor: { line: 1, column: 0 }, snippet: "charge" },
    { file, check: second.address, anchor: { line: 2, column: 0 }, snippet: "refund" },
  ]);
});
