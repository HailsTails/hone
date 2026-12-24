import { assert, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import { readOxlintScriptExceptions } from "./script-exceptions.ts";
import { readOxlintToolchain } from "./toolchain/oxlint-toolchain.ts";

it.each([
  {
    name: "leaves a governing config unreported",
    manifest: '{"scripts":{"lint":"oxlint -c .oxlintrc.json ."}}',
    exceptions: [],
  },
  {
    name: "reports only the ignore pattern that omits a checked file",
    manifest: `{"scripts":{
      "unchecked":"oxlint --ignore-pattern '**/runner.test.ts' .",
      "checked":"oxlint --ignore-pattern '**/script-exceptions.test.ts' ."
    }}`,
    exceptions: [
      {
        check: "positional-parameters#parameter-count",
        kind: "command-line-option",
        location: "package.json",
        script: "checked",
        option: "--ignore-pattern **/script-exceptions.test.ts",
        cause: { kind: "weakens-run" },
      },
    ],
  },
])("$name", ({ manifest, exceptions }) => {
  const path = createDefaultPathPort({});
  const root = absolutePathSchema.parse(
    path.join({ segments: [import.meta.dirname, "../../../../.."] }),
  );
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const config = createRepoPath(".oxlintrc.json");
  assert(config.outcome === "ok");
  const checked = createRepoPath(
    "src/infrastructure/engines/oxlint/runner/script-exceptions.test.ts",
  );
  assert(checked.outcome === "ok");
  const packageFile = createRepoPath("package.json");
  assert(packageFile.outcome === "ok");
  const projectionFile = createRepoPath("hone.oxlint.json");
  assert(projectionFile.outcome === "ok");
  const fileText = {
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: manifest,
    }),
  };

  const observedExceptions = readOxlintScriptExceptions({
    repoRoot: root,
    fileText,
    trackedPaths: [packageFile.value, config.value],
    resolveCli: () =>
      readOxlintToolchain({ folder: root, peerFolders: [], typeNeed: "needs-no-types" }),
    disableConfiguration: path.join({
      segments: [import.meta.dirname, "toolchain/disable-inspection.json"],
    }),
    scopes: [
      {
        directory: undefined,
        config: config.value,
        files: [checked.value],
        file: projectionFile.value,
      },
    ],
    rules: [
      {
        binding: {
          ruleSet: TOOL_RULE_SET,
          address: "positional-parameters#parameter-count",
          engine: "oxlint",
          pieceRoot: "/hone",
          settingValues: {},
          edition: firstEdition.value,
          checkOptions: { kind: "piece" },
          anchor: { kind: "keyword", keyword: "function" },
          settings: { rule: "eslint/max-params" },
        },
        rule: { kind: "native", id: "eslint/max-params", options: [] },
      },
    ],
  });

  expect(observedExceptions).toEqual({ outcome: "ok", value: exceptions });
});
