import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import type { RunnerClause } from "../../../domain/runner/runner-module-types.ts";
import { selectClause } from "./version-one-clause-selection.ts";

const PIECE_ROOT = "/install/mechanisms/eslint/CD-14";

const CLASS_SETTINGS = {
  pluginNamespace: "hone",
  pluginModule: "cd14/cd14.eslint-plugin.ts",
  rule: "no-class-authoring",
};

const createClassClause = (request: {
  readonly address: ClauseAddress;
  readonly settings: unknown;
  readonly edition: Edition;
}): RunnerClause => ({
  address: request.address,
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: PIECE_ROOT,
  clauseSettings: {},
  settings: request.settings,
  edition: request.edition,
});

describe("selectClause", () => {
  it("reads a clause's piece settings into its rule id and rule input, with piece options when no check is authored", () => {
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClassClause({
      address: address.value,
      settings: CLASS_SETTINGS,
      edition: firstEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        clause,
        ruleId: "hone/no-class-authoring",
        rule: {
          pieceRoot: PIECE_ROOT,
          settings: CLASS_SETTINGS,
          edition: firstEdition.value,
          checkOptions: { kind: "piece" },
        },
      },
    });
  });

  it("resolves the options of an authored check for Hone's own rule set", () => {
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = { ...CLASS_SETTINGS, authoredCheck: "positional-parameters#parameter-count" };
    const clause = createClassClause({
      address: address.value,
      settings,
      edition: firstEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        clause,
        ruleId: "hone/no-class-authoring",
        rule: {
          pieceRoot: PIECE_ROOT,
          settings,
          edition: firstEdition.value,
          checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
        },
      },
    });
  });

  it("gives the piece's own options for an authored check in a team's rule set", () => {
    const address = createClauseAddress("acme/CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = {
      pluginNamespace: "acme",
      pluginModule: "max-params.ts",
      rule: "max-params",
      authoredCheck: "positional-parameters#parameter-count",
      options: [{ max: 4 }],
    };
    const clause = createClassClause({
      address: address.value,
      settings,
      edition: firstEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        clause,
        ruleId: "acme/max-params",
        rule: {
          pieceRoot: PIECE_ROOT,
          settings,
          edition: firstEdition.value,
          checkOptions: { kind: "piece" },
        },
      },
    });
  });

  it("hands the clause's edition to the rule input and to the authored check's options", () => {
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const settings = { ...CLASS_SETTINGS, authoredCheck: "test-switched-off#skipped-tests" };
    const clause = createClassClause({
      address: address.value,
      settings,
      edition: secondEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        clause,
        ruleId: "hone/no-class-authoring",
        rule: {
          pieceRoot: PIECE_ROOT,
          settings,
          edition: secondEdition.value,
          checkOptions: { kind: "skipped-tests", coverage: "including-conditional-and-todo" },
        },
      },
    });
  });

  it("is piece-invalid, naming the piece root, for settings outside the schema", () => {
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClassClause({
      address: address.value,
      settings: { rule: 1 },
      edition: firstEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: {
          kind: "unconverted",
          text: "✖ Invalid input: expected string, received undefined\n  → at pluginNamespace\n✖ Invalid input: expected string, received number\n  → at rule\n✖ Invalid input: expected string, received undefined\n  → at pluginModule",
        },
      },
    });
  });

  it("is piece-invalid for a namespace the clause's rule set does not own", () => {
    const address = createClauseAddress("acme/ACME-2#scratch-files");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClassClause({
      address: address.value,
      settings: { ...CLASS_SETTINGS, pluginNamespace: "other" },
      edition: firstEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: {
          kind: "unconverted",
          text: "the plugin namespace other is not owned by the rule set acme; use acme or acme-<name>",
        },
      },
    });
  });

  it("refuses a namespace Hone owns before one the rule set does not own, for the reserved namespace too", () => {
    const address = createClauseAddress("acme/ACME-2#scratch-files");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClassClause({
      address: address.value,
      settings: { ...CLASS_SETTINGS, pluginNamespace: "hone-core" },
      edition: firstEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: {
          kind: "unconverted",
          text: "the plugin namespace hone-core belongs to Hone; the rule set acme must use acme or acme-<name>",
        },
      },
    });
  });

  it.each([
    {
      pluginNamespace: "hone",
      detail:
        "the plugin namespace hone belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-x",
      detail:
        "the plugin namespace hone-x belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-acme",
      detail:
        "the plugin namespace hone-acme belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
  ])(
    "refuses the namespace $pluginNamespace for a team piece as belonging to the tool",
    ({ pluginNamespace, detail }) => {
      const address = createClauseAddress("acme/CD-14#class-syntax");
      assert(address.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const clause = createClassClause({
        address: address.value,
        settings: { ...CLASS_SETTINGS, pluginNamespace },
        edition: firstEdition.value,
      });

      const selected = selectClause({ clause });

      expect(selected).toEqual({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: { kind: "unconverted", text: detail },
        },
      });
    },
  );

  it.each([
    {
      pluginNamespace: "loops",
      detail:
        "the plugin namespace loops is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "acmeish",
      detail:
        "the plugin namespace acmeish is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "acm",
      detail: "the plugin namespace acm is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "honeycomb",
      detail:
        "the plugin namespace honeycomb is not owned by the rule set acme; use acme or acme-<name>",
    },
  ])(
    "refuses the namespace $pluginNamespace for a team piece as not owned by its rule set",
    ({ pluginNamespace, detail }) => {
      const address = createClauseAddress("acme/CD-14#class-syntax");
      assert(address.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const clause = createClassClause({
        address: address.value,
        settings: { ...CLASS_SETTINGS, pluginNamespace },
        edition: firstEdition.value,
      });

      const selected = selectClause({ clause });

      expect(selected).toEqual({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: { kind: "unconverted", text: detail },
        },
      });
    },
  );

  it.each([
    { pluginNamespace: "honeycomb", ruleId: "honeycomb/no-class-authoring" },
    { pluginNamespace: "honeycomb-x", ruleId: "honeycomb-x/no-class-authoring" },
  ])(
    "accepts the namespace $pluginNamespace for the team rule set honeycomb",
    ({ pluginNamespace, ruleId }) => {
      const address = createClauseAddress("honeycomb/CD-14#class-syntax");
      assert(address.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const settings = { ...CLASS_SETTINGS, pluginNamespace };
      const clause = createClassClause({
        address: address.value,
        settings,
        edition: firstEdition.value,
      });

      const selected = selectClause({ clause });

      expect(selected).toEqual({
        outcome: "ok",
        value: {
          clause,
          ruleId,
          rule: {
            pieceRoot: PIECE_ROOT,
            settings,
            edition: firstEdition.value,
            checkOptions: { kind: "piece" },
          },
        },
      });
    },
  );

  it("leaves the reserved namespace to the runner on Hone's own rule set", () => {
    const address = createClauseAddress("CD-14#class-syntax");
    assert(address.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = { ...CLASS_SETTINGS, pluginNamespace: "hone-core" };
    const clause = createClassClause({
      address: address.value,
      settings,
      edition: firstEdition.value,
    });

    const selected = selectClause({ clause });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        clause,
        ruleId: "hone-core/no-class-authoring",
        rule: {
          pieceRoot: PIECE_ROOT,
          settings,
          edition: firstEdition.value,
          checkOptions: { kind: "piece" },
        },
      },
    });
  });
});
