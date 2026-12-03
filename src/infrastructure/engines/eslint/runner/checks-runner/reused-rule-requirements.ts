import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { UnavailableCheck } from "../../../../../domain/runner/unavailable-check.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { ReusedRuleSourceStates } from "../pieces/reused-rule-sources-port.ts";

type ReusingCheck = { readonly check: CheckAddressText; readonly reuses: ReusedRuleSource };

const mapBindingsToReusingChecks = (request: {
  readonly bindings: readonly CheckBinding[];
}): readonly ReusingCheck[] =>
  request.bindings.flatMap((binding) => {
    const settings = eslintPieceSettingsSchema.safeParse(binding.settings);
    return settings.success && settings.data.reuses !== undefined
      ? [{ check: binding.address, reuses: settings.data.reuses }]
      : [];
  });

export const mapBindingsToReusedSources = (request: {
  readonly bindings: readonly CheckBinding[];
}): readonly ReusedRuleSource[] => [
  ...new Set(mapBindingsToReusingChecks(request).map(({ reuses }) => reuses)),
];

export const findUnavailableChecks = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly states: ReusedRuleSourceStates;
}): readonly UnavailableCheck[] =>
  mapBindingsToReusingChecks(request).flatMap(({ check, reuses }) => {
    const source = request.states[reuses];
    return source.state === "unavailable" ? [{ check, peers: source.peers }] : [];
  });
