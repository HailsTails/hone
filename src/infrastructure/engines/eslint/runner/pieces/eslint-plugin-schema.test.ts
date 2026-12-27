import { assert, describe, expect, it } from "vitest";

import { eslintPluginModuleSchema, inlineConfigNodesSchema } from "./eslint-plugin-schema.ts";

const createsNoVisitor = () => ({});

const noClassRule = {
  meta: {
    type: "problem",
    messages: { found: "class authored" },
    schema: [],
    docs: { description: "no class authoring" },
    fixable: "code",
  },
  create: createsNoVisitor,
};

describe("eslintPluginModuleSchema", () => {
  it("accepts a module default-exporting a plugin whose rules each carry a meta type and a create function", () => {
    const parsed = eslintPluginModuleSchema.safeParse({
      default: { rules: { "no-class": noClassRule } },
    });

    expect(parsed.success).toBe(true);
  });

  it("omits an explicitly undefined message catalogue", () => {
    const rule = { ...noClassRule, meta: { type: "problem", messages: undefined } };
    const plugin = { default: { rules: { "no-class": rule } } };

    const parsed = eslintPluginModuleSchema.parse(plugin);
    const loaded = parsed.default.rules["no-class"];
    assert.isDefined(loaded);

    expect(loaded.meta).toStrictEqual({ type: "problem" });
  });

  it("accepts a rule whose meta has no messages", () => {
    const parsed = eslintPluginModuleSchema.safeParse({
      default: {
        rules: { "no-class": { meta: { type: "suggestion" }, create: createsNoVisitor } },
      },
    });

    expect(parsed.success).toBe(true);
  });

  it("keeps the rule meta fields the schema does not name", () => {
    const parsed = eslintPluginModuleSchema.safeParse({
      default: { rules: { "no-class": noClassRule } },
    });

    assert(parsed.success);
    const rule = parsed.data.default.rules["no-class"];
    assert.isDefined(rule);

    expect(rule.meta).toEqual(noClassRule.meta);
  });

  it("keeps the plugin fields beside its rules", () => {
    const parsed = eslintPluginModuleSchema.safeParse({
      default: { meta: { name: "cd14" }, rules: { "no-class": noClassRule } },
    });

    assert(parsed.success);

    expect(parsed.data.default["meta"]).toEqual({ name: "cd14" });
  });

  it("refuses a rule whose create is not a function, at its create key", () => {
    const parsed = eslintPluginModuleSchema.safeParse({
      default: { rules: { "no-class": { meta: { type: "problem" }, create: 3 } } },
    });

    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert.isDefined(issue);

    expect(parsed.error.issues).toHaveLength(1);
    expect(issue.path).toEqual(["default", "rules", "no-class", "create"]);
  });

  it("refuses a module with no default export, at the default key", () => {
    const parsed = eslintPluginModuleSchema.safeParse({ classAuthoringPlugin: { rules: {} } });

    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert.isDefined(issue);

    expect(parsed.error.issues).toHaveLength(1);
    expect(issue.path).toEqual(["default"]);
  });

  it("makes a parsed rule's create throw when it returns a visitor that is not a function", () => {
    const parsedModule = eslintPluginModuleSchema.parse({
      default: {
        rules: { "no-class": { meta: { type: "problem" }, create: () => ({ ["Program"]: 3 }) } },
      },
    });

    const rule = parsedModule.default.rules["no-class"];
    assert.isDefined(rule);
    expect(() => rule.create({})).toThrow();
  });
});

describe("inlineConfigNodesSchema", () => {
  it("accepts the comment nodes ESLint returns, keeping their location", () => {
    const blockDisableNode = {
      type: "Block",
      value: " eslint-disable cd/no-class ",
      range: [13, 45],
      loc: { start: { line: 2, column: 0 }, end: { line: 2, column: 32 } },
    };

    const parsed = inlineConfigNodesSchema.safeParse([
      blockDisableNode,
      {
        type: "Line",
        value: " eslint-disable-line cd/no-class",
        range: [13, 46],
        loc: { start: { line: 1, column: 13 }, end: { line: 1, column: 46 } },
      },
    ]);

    expect(parsed).toEqual({
      success: true,
      data: [
        blockDisableNode,
        {
          type: "Line",
          value: " eslint-disable-line cd/no-class",
          range: [13, 46],
          loc: { start: { line: 1, column: 13 }, end: { line: 1, column: 46 } },
        },
      ],
    });
  });

  it("refuses a node list that is not an array", () => {
    const parsed = inlineConfigNodesSchema.safeParse(undefined);

    expect(parsed.success).toBe(false);
  });

  it("refuses a node with no value, at its value key", () => {
    const parsed = inlineConfigNodesSchema.safeParse([
      { type: "Block", loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 4 } } },
    ]);

    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert.isDefined(issue);

    expect(parsed.error.issues).toHaveLength(1);
    expect(issue.path).toEqual([0, "value"]);
  });
});
