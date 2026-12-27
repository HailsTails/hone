import type { ConventionKey } from "../settings/conventions.ts";
import type { ExampleList } from "./authored-rule-set-types.ts";
import type { SourceCaseFault } from "./source-case-fault.ts";

export type CheckExamplesFault =
  | SourceCaseFault
  | {
      readonly kind: "example-of-unknown-check";
      readonly example: string;
      readonly check: string;
    }
  | { readonly kind: "shared-example-without-check"; readonly example: string }
  | {
      readonly kind: "check-without-example";
      readonly check: string;
      readonly list: ExampleList;
    }
  | {
      readonly kind: "example-edition-undeclared";
      readonly example: string;
      readonly edition: string;
      readonly declared: readonly string[];
    }
  | {
      readonly kind: "example-convention-unread";
      readonly example: string;
      readonly convention: ConventionKey;
    };
