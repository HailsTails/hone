import {
  type CheckOptionBinding,
  type HoneCheckOptions,
  nonNullAssertionMessage,
} from "../../../../../domain/rule-set/check-options.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { FolderCheckOptions } from "../../../../../domain/rule-set/folder-check-options.ts";
import type { JsonValue } from "../../../../../domain/settings/json-values/json-value.ts";
import type { FolderOptions } from "../../../protocol/check-scope/folder-options.ts";
import type {
  EslintPieceSettings,
  RuleOptions,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { ruleOptionsOf } from "../../../protocol/plugin-settings/rule-options.ts";
import {
  typescriptEslintClassOptions,
  typescriptEslintNamingOptions,
} from "../../../protocol/plugin-settings/typescript-eslint-options.ts";

const createEslintArguments = (options: HoneCheckOptions): RuleOptions => {
  switch (options.kind) {
    case "parameter-count":
      return [{ max: options.maximumSlots, countVoidThis: options.voidReceiver === "count" }];
    case "parameter-reassignment":
      return [{ props: options.assignments === "binding-and-properties" }];
    case "static-members-only":
      return typescriptEslintClassOptions(options);
    case "naming-convention":
      return typescriptEslintNamingOptions(options);
    case "filename-case":
      return [{ casings: [...options.casings] }];
    case "non-null-assertions":
      return options.rejects.map((assertion) => ({
        selector: assertion === "asserted-value" ? "TSNonNullExpression" : "[definite=true]",
        message: nonNullAssertionMessage[assertion],
      }));
    case "skipped-tests":
      return options.coverage === "including-conditional-and-todo" ? ["conditional-and-todo"] : [];
  }
};

export const readEslintCheckOptions = (request: {
  readonly settings: EslintPieceSettings;
  readonly edition: Edition;
  readonly checkOptions: CheckOptionBinding["checkOptions"];
}): RuleOptions => {
  const { checkOptions } = request;
  return checkOptions.kind === "piece"
    ? ruleOptionsOf(request)
    : createEslintArguments(checkOptions);
};

export const readEslintFolderOptions = (request: {
  readonly folderOptions?: readonly FolderCheckOptions[] | undefined;
}): readonly FolderOptions<JsonValue>[] =>
  (request.folderOptions ?? []).map(({ folder, checkOptions }) => ({
    folder,
    options: createEslintArguments(checkOptions),
  }));
