import type { UnconvertedText } from "../report/unconverted-text.ts";
import type { PieceFault } from "./piece-fault.ts";

export type HonePluginFault =
  | { readonly kind: "piece-unreadable"; readonly pieceFile: string; readonly detail: string }
  | { readonly kind: "piece-unbuilt"; readonly pieceFile: string; readonly fault: PieceFault }
  | { readonly kind: "check-rule-missing"; readonly ruleId: string };

export type ToolFault =
  | UnconvertedText
  | HonePluginFault
  | {
      readonly kind: "namespace-plugin-unbuilt";
      readonly namespace: string;
      readonly fault: PieceFault;
    };
