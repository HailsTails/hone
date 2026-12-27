import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapNotIncludedCauseToText, mapUnconfiguredCauseToText } from "./projection-cause-text.ts";

describe("mapNotIncludedCauseToText", () => {
  it.each([
    {
      cause: { kind: "eslint-file-outside-projection" },
      file: "hone.eslint.ts",
      carried: /\bhone\.eslint\.ts\b.*\bhone\.eslint\.ts\b/u,
    },
    {
      cause: { kind: "eslint-rule-unconfigured", ruleId: "hone/parameter-count" },
      file: "hone.eslint.mjs",
      carried: /\bhone\/parameter-count\b.*\bhone\.eslint\.mjs\b.*\bhone\.eslint\.mjs\b/u,
    },
    {
      cause: { kind: "oxlint-projection-not-extended" },
      file: "packages/web/hone.oxlint.json",
      carried: / \.\/hone\.oxlint\.json .*\bpackages\/web,/u,
    },
    {
      cause: { kind: "oxlint-projection-not-extended" },
      file: "hone.oxlint.json",
      carried: / \.\/hone\.oxlint\.json /u,
    },
  ] as const)("carries what $cause.kind names for $file", ({ cause, file, carried }) => {
    const projection = createRepoPath(file);
    assert(projection.outcome === "ok");

    const text = mapNotIncludedCauseToText({ cause, file: projection.value });

    expect(text).toMatch(carried);
  });

  it.each([
    {
      kind: "eslint-recorded-rule-on",
      carried:
        /\bsrc\/wide\.ts\b.*\bhone\/parameter-count off\b.*\bhone\/parameter-count on\b.*\bhone\.eslint\.mjs\b/u,
    },
    {
      kind: "eslint-recorded-rule-unconfigured",
      carried:
        /\bsrc\/wide\.ts\b.*\bhone\/parameter-count off\b.*\bhone\/parameter-count unconfigured\b.*\bhone\.eslint\.mjs\b/u,
    },
  ] as const)("carries the recorded file, its rule and its setting for $kind", (row) => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const recorded = createRepoPath("src/wide.ts");
    assert(recorded.outcome === "ok");

    const text = mapNotIncludedCauseToText({
      cause: { kind: row.kind, recordedFile: recorded.value, ruleId: "hone/parameter-count" },
      file: file.value,
    });

    expect(text).toMatch(row.carried);
  });

  it("carries each rule and file of an override after the projection, and the config that loads it", () => {
    const file = createRepoPath("packages/web/hone.oxlint.json");
    assert(file.outcome === "ok");
    const config = createRepoPath("packages/app/.oxlintrc.json");
    assert(config.outcome === "ok");

    const text = mapNotIncludedCauseToText({
      cause: {
        kind: "oxlint-override-after-projection",
        config: config.value,
        rules: ["max-params", "no-console"],
        files: ["src/wide.ts", "src/tall.ts"],
      },
      file: file.value,
    });

    expect(text).toMatch(
      /\bpackages\/app\/\.oxlintrc\.json\b.*\bmax-params, no-console\b.*\bsrc\/wide\.ts, src\/tall\.ts\b.* \.\/hone\.oxlint\.json .*\bpackages\/web,/u,
    );
  });

  it("names a projection at the repository root for an override after it", () => {
    const file = createRepoPath("hone.oxlint.json");
    assert(file.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");

    const text = mapNotIncludedCauseToText({
      cause: {
        kind: "oxlint-override-after-projection",
        config: config.value,
        rules: ["max-params"],
        files: ["src/wide.ts"],
      },
      file: file.value,
    });

    expect(text).toMatch(
      / \.oxlintrc\.json .*\bmax-params\b.*\bsrc\/wide\.ts\b.* \.\/hone\.oxlint\.json /u,
    );
  });
});

describe("mapUnconfiguredCauseToText", () => {
  it.each([
    {
      kind: "eslint-config-absent",
      file: "packages/web/hone.eslint.mjs",
      carried: /^packages\/web /u,
    },
    {
      kind: "oxlint-config-untracked",
      file: "packages/app/hone.oxlint.json",
      carried: /^packages\/app .*\bnode \/work\/hone\.js project --repo \/work$/u,
    },
    {
      kind: "oxlint-config-untracked",
      file: "hone.oxlint.json",
      carried: /^the repository root .*\bnode \/work\/hone\.js project --repo \/work$/u,
    },
  ] as const)("carries the folder with no configuration for $kind of $file", (row) => {
    const file = createRepoPath(row.file);
    assert(file.outcome === "ok");

    const text = mapUnconfiguredCauseToText({
      cause: { kind: row.kind },
      file: file.value,
      projectCommand: "node /work/hone.js project --repo /work",
    });

    expect(text).toMatch(row.carried);
  });
});
