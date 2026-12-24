import type { CatalogueReadFailure } from "../../domain/language-layer/catalogue-failure.ts";
import type { AddressedCheck } from "../../domain/language-layer/check-address-text.ts";
import type { Result } from "../../domain/result.ts";
import type { EngineBindings } from "../../domain/rule-set/engine-bindings.ts";

export type EngineBindingsRepository = {
  readonly read: (request: {
    readonly checks: readonly AddressedCheck[];
  }) => Result<EngineBindings, CatalogueReadFailure>;
};
