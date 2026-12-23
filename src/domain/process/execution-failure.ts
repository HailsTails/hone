import type { ParserText } from "../report/parser-text.ts";

export type ExecutionOutput = {
  readonly stdout: string;
  readonly stderr: string;
};

export type ExecutionFailure =
  | { readonly kind: "policy-invalid"; readonly parserText: ParserText<"zod" | "node"> }
  | {
      readonly kind: "launch-failed";
      readonly parserText: ParserText<"node">;
      readonly stdout: string;
      readonly stderr: string;
    }
  | { readonly kind: "timed-out"; readonly stdout: string; readonly stderr: string }
  | { readonly kind: "output-limit-exceeded"; readonly stdout: string; readonly stderr: string }
  | {
      readonly kind: "terminated";
      readonly signal: string;
      readonly stdout: string;
      readonly stderr: string;
    }
  | { readonly kind: "exit-unreported"; readonly stdout: string; readonly stderr: string }
  | { readonly kind: "reply-unread"; readonly stdout: string; readonly stderr: string }
  | {
      readonly kind: "host-failed";
      readonly parserText: ParserText<"node">;
      readonly stdout: string;
      readonly stderr: string;
    };
