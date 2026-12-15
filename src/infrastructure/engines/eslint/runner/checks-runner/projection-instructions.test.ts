import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ProjectionMiss, UnappliedSetting } from "../native-exceptions/projection-miss.ts";
import {
  createIncludeProjectionInstructions,
  createUnconfiguredSliceInstructions,
} from "./projection-instructions.ts";

describe("createIncludeProjectionInstructions", () => {
  it.each<{
    readonly named: string;
    readonly judged: ProjectionMiss | undefined;
    readonly instructions: string;
  }>([
    {
      named: "no judged miss",
      judged: undefined,
      instructions:
        "the eslint configuration leaves the projection out of effect for a file under check; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    },
    {
      named: "a rule no file under check configures",
      judged: { reason: "rule-unconfigured", ruleId: "hone/parameter-count" },
      instructions:
        "the eslint configuration leaves the projection out of effect: no file under check has hone/parameter-count configured; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    },
  ])("words the projection left out of effect for $named", ({ judged, instructions }) => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");

    const written = createIncludeProjectionInstructions({ file: file.value, judged });

    expect(written).toBe(instructions);
  });

  it.each<{
    readonly setting: UnappliedSetting;
    readonly instructions: string;
  }>([
    {
      setting: "on",
      instructions:
        "the eslint configuration leaves the projection out of effect: src/wide.ts has a record that turns hone/parameter-count off, but the configuration leaves hone/parameter-count on there; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    },
    {
      setting: "unconfigured",
      instructions:
        "the eslint configuration leaves the projection out of effect: src/wide.ts has a record that turns hone/parameter-count off, but the configuration leaves hone/parameter-count unconfigured there; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    },
  ])(
    "words the projection left out of effect for a recorded file the configuration leaves the rule $setting in",
    ({ setting, instructions }) => {
      const paths = [createRepoPath("hone.eslint.mjs"), createRepoPath("src/wide.ts")] as const;
      const [file, recorded] = paths;
      assert(file.outcome === "ok");
      assert(recorded.outcome === "ok");

      const written = createIncludeProjectionInstructions({
        file: file.value,
        judged: {
          reason: "record-unapplied",
          file: recorded.value,
          ruleId: "hone/parameter-count",
          setting,
        },
      });

      expect(written).toBe(instructions);
    },
  );

  it("names the typed projection to spread when the repository projects the ts kind", () => {
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");

    const written = createIncludeProjectionInstructions({ file: file.value, judged: undefined });

    expect(written).toBe(
      "the eslint configuration leaves the projection out of effect for a file under check; spread the default export of hone.eslint.ts, or of a package's own hone.eslint.ts in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    );
  });
});

describe("createUnconfiguredSliceInstructions", () => {
  it("names the folder of the slice that no eslint configuration file loads", () => {
    const slice = createRepoPath("packages/web/hone.eslint.mjs");
    assert(slice.outcome === "ok");

    const written = createUnconfiguredSliceInstructions({ slice: slice.value });

    expect(written).toBe(
      "packages/web has no eslint configuration file on disk, so nothing loads that slice; run the tool that generates it (for sku, sku configure) before the check",
    );
  });
});
