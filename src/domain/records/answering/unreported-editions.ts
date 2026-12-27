import type { Edition } from "../../rule-set/edition-types.ts";
import type { CheckBinding } from "../../runner/check-binding.ts";
import type { UnreportedSpecific } from "../hone-records/record-reach.ts";
import type { UnreportedBinding } from "./answering.ts";

export type EditionedSpecific = UnreportedSpecific & { readonly from?: Edition };

export type EditionedUnreportedBinding = Omit<UnreportedBinding, "unreported"> & {
  readonly unreported: readonly EditionedSpecific[];
};

const mapSpecificToEditioned = (request: {
  readonly unreported: UnreportedSpecific;
  readonly bindings: readonly CheckBinding[];
}): EditionedSpecific => {
  const { unreported } = request;
  const from = request.bindings.find((binding) => binding.address === unreported.check)
    ?.findingSpecificsFrom?.[unreported.specific];
  return from === undefined ? unreported : { ...unreported, from };
};

export const mapUnreportedToEditioned = (request: {
  readonly unreported: UnreportedBinding;
  readonly bindings: readonly CheckBinding[];
}): EditionedUnreportedBinding => ({
  ...request.unreported,
  unreported: request.unreported.unreported.map((unreported) =>
    mapSpecificToEditioned({ unreported, bindings: request.bindings }),
  ),
});
