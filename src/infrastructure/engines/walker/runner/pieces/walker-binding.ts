import type { FieldRefused } from "../../../../../domain/json-values/field-refused.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { readDocumentFields } from "../../../../content-files/document-fields.ts";
import type { DirectiveEscape } from "./type-directives.ts";
import { type WalkerPieceSettings, walkerPieceSettingsSchema } from "./walker-check-schema.ts";

export type WalkerBinding = {
  readonly binding: CheckBinding;
  readonly settings: WalkerPieceSettings;
};

export const createWalkerBinding = (request: {
  readonly binding: CheckBinding;
}): Result<WalkerBinding, readonly FieldRefused[]> => {
  const settings = readDocumentFields({
    schema: walkerPieceSettingsSchema,
    document: request.binding.settings,
  });
  if (settings.outcome === "failed") return settings;
  const { types, escapingDirectives = [] } = settings.value;
  return types === "read" && escapingDirectives.length > 0
    ? {
        outcome: "failed",
        error: [
          {
            kind: "field-refused",
            path: ["escapingDirectives"],
            refusal: { kind: "left-out-when-types-read" },
          },
        ],
      }
    : { outcome: "ok", value: { binding: request.binding, settings: settings.value } };
};

export const mapWalkerBindingToEscape = (request: {
  readonly walkerBinding: WalkerBinding;
}): DirectiveEscape => ({
  check: request.walkerBinding.binding.address,
  directives: request.walkerBinding.settings.escapingDirectives ?? [],
});
