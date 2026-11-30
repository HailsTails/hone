import type {
  ScriptOptionCause,
  UnreadableScriptForm,
} from "../../../domain/runner/runner-result-types.ts";
import { quoted } from "../printed-text.ts";

export type ScriptOptionAdvice = { readonly problem: string; readonly fix: string };

const UNJUDGED_OPTION = "so Hone cannot tell what the option does to the files under check";

const UNREADABLE_FORM: Readonly<Record<UnreadableScriptForm, string>> = {
  "here-document": "a heredoc",
  "command-substitution": "command substitution",
};

export const scriptOptionAdviceOf = (request: {
  readonly cause: ScriptOptionCause;
}): ScriptOptionAdvice => {
  const { cause } = request;
  switch (cause.kind) {
    case "weakens-run":
      return {
        problem: "weakens the script's whole run, so no record can cover it",
        fix: "remove it from the script",
      };
    case "after-another-command":
      return {
        problem: `${cause.command} is not the first command of its script, ${UNJUDGED_OPTION}`,
        fix: `give ${cause.command} a script of its own, such as ${quoted({ text: cause.invocation })}`,
      };
    case "wrapped":
      return {
        problem: `${quoted({ text: cause.wrapper })} comes before ${cause.command} and is neither a package runner nor a NAME=value setting, ${UNJUDGED_OPTION}`,
        fix: `put only package runners and NAME=value settings before ${cause.command}`,
      };
    case "unreadable":
    case "unreadable-form": {
      const form =
        cause.kind === "unreadable" ? "unreadable shell syntax" : UNREADABLE_FORM[cause.form];
      return {
        problem: `the script uses ${form}, so Hone cannot read what the script passes to ${cause.command} or tell what that does to the files under check`,
        fix: "rewrite the script without that form",
      };
    }
  }
};
