import { z } from "zod";

const ruleVisitorSchema = z.record(
  z.string(),
  z.function({ input: z.array(z.unknown()), output: z.unknown() }),
);

const ruleMetadata = z.looseObject({
  type: z.enum(["problem", "suggestion", "layout"]),
  messages: z.record(z.string(), z.string()).optional(),
});

type RuleMetadata = Omit<z.output<typeof ruleMetadata>, "messages"> & {
  readonly type: z.output<typeof ruleMetadata>["type"];
  readonly messages?: Record<string, string>;
};

export const pieceRuleSchema = z.looseObject({
  meta: ruleMetadata.transform(({ messages, ...meta }): RuleMetadata =>
    messages === undefined ? meta : { ...meta, messages },
  ),
  create: z.function({ input: [z.unknown()], output: ruleVisitorSchema }),
});

export const eslintPluginModuleSchema = z.object({
  default: z.looseObject({ rules: z.record(z.string(), pieceRuleSchema) }),
});

export type LoadedEslintPlugin = z.infer<typeof eslintPluginModuleSchema>["default"];

export const inlineConfigNodeSchema = z.looseObject({
  type: z.enum(["Line", "Block"]),
  value: z.string(),
});

export const inlineConfigNodesSchema = z.array(inlineConfigNodeSchema);
export type InlineConfigNode = z.output<typeof inlineConfigNodesSchema>[number];
