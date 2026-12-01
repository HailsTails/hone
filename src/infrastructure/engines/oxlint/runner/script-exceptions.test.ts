import { expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { absoluteRootOf } from "../../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { editionOf } from "../../../../domain/rule-set/edition-of.ts";
import { readOxlintScriptExceptions } from "./script-exceptions.ts";

it("does not report an explicit config that already governs the checked files", () => {
  const config = repoPathOf(".oxlintrc.json");
  const fileText = {
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: '{"scripts":{"lint":"oxlint -c .oxlintrc.json ."}}',
    }),
  };

  const exceptions = readOxlintScriptExceptions({
    repoRoot: absoluteRootOf("/repo"),
    fileText,
    trackedPaths: [repoPathOf("package.json"), config],
    scopes: [
      {
        folder: "",
        config,
        files: [repoPathOf("src/value.ts")],
        file: repoPathOf("hone.oxlint.json"),
      },
    ],
    rules: [
      {
        binding: {
          ruleSet: TOOL_RULE_SET,
          address: "positional-parameters#parameter-count",
          engine: "oxlint",
          pieceRoot: "/hone",
          checkSettings: {},
          edition: editionOf("1"),
          checkOptions: { kind: "none" },
          anchor: { kind: "keyword", keyword: "function" },
          settings: { rule: "eslint/max-params" },
        },
        rule: { kind: "native", id: "eslint/max-params", options: [] },
      },
    ],
  });

  expect(exceptions).toEqual({ outcome: "ok", value: [] });
});
