import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { DirectiveEscape } from "./type-directives.ts";
import { type WalkerPieceSettings, walkerPieceSettingsSchema } from "./walker-check-schema.ts";

export type WalkerBinding = {
  readonly binding: CheckBinding;
  readonly settings: WalkerPieceSettings;
};

export const createWalkerBinding = (request: {
  readonly binding: CheckBinding;
}): Result<WalkerBinding, string> => {
  const settings = walkerPieceSettingsSchema.safeParse(request.binding.settings);
  return settings.success
    ? { outcome: "ok", value: { binding: request.binding, settings: settings.data } }
    : { outcome: "failed", error: settings.error.message };
};

export const mapWalkerBindingToEscape = (request: {
  readonly walkerBinding: WalkerBinding;
}): DirectiveEscape => ({
  check: request.walkerBinding.binding.address,
  directives: request.walkerBinding.settings.escapingDirectives ?? [],
});
