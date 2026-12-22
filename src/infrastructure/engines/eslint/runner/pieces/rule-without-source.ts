import type { PieceRule, ReusedRulePort } from "./reused-rule-port.ts";

const createNoVisitor = (): Readonly<Record<string, never>> => ({});

export const RULE_WITHOUT_SOURCE: PieceRule = {
  meta: { type: "problem", schema: false },
  create: createNoVisitor,
};

export const createSourcelessRulePort = (port: ReusedRulePort): ReusedRulePort => ({
  read: (request) => {
    const read = port.read(request);
    return read.outcome === "failed" && read.error.kind === "source-unread"
      ? { outcome: "ok", value: RULE_WITHOUT_SOURCE }
      : read;
  },
});
