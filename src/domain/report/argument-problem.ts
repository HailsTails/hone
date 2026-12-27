import type { CommandOption, Subcommand, ValueOption } from "../command-line/command-options.ts";
import type { UnconvertedText } from "./unconverted-text.ts";

export type ArgumentProblem =
  | { readonly kind: "command-missing" }
  | { readonly kind: "command-unknown"; readonly given: string }
  | { readonly kind: "flag-extra"; readonly flag: string; readonly given: string }
  | {
      readonly kind: "argument-unexpected";
      readonly subcommand: Subcommand;
      readonly given: string;
    }
  | { readonly kind: "option-unknown"; readonly subcommand: Subcommand; readonly given: string }
  | { readonly kind: "option-joined"; readonly option: ValueOption; readonly given: string }
  | { readonly kind: "value-missing"; readonly option: ValueOption }
  | { readonly kind: "option-repeated"; readonly option: CommandOption }
  | {
      readonly kind: "option-required";
      readonly subcommand: Subcommand;
      readonly option: ValueOption;
    }
  | {
      readonly kind: "choice-invalid";
      readonly option: ValueOption;
      readonly choices: readonly string[];
      readonly given: string;
    }
  | { readonly kind: "repo-unresolvable"; readonly given: string }
  | { readonly kind: "path-invalid"; readonly option: ValueOption; readonly given: string }
  | { readonly kind: "target-with-base-revision" }
  | { readonly kind: "pre-push-with-base-revision" }
  | { readonly kind: "pre-push-outside-hook" }
  | { readonly kind: "whys-unpaired" }
  | { readonly kind: "answers-unowned"; readonly given: string }
  | UnconvertedText;
