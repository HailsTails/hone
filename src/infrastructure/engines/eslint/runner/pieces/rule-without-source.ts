import type { PieceRule } from "./reused-rule-port.ts";

const createNoVisitor = (): Readonly<Record<string, never>> => ({});

export const RULE_WITHOUT_SOURCE: PieceRule = {
  meta: { type: "problem", schema: false },
  create: createNoVisitor,
};
