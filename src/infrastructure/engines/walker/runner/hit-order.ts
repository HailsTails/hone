import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckHit } from "../../../../domain/runner/check-observations.ts";

type BindingOrder = { readonly bindings: readonly CheckBinding[] };

const mapHitToRank = (request: BindingOrder & { readonly hit: CheckHit }): number =>
  request.bindings.findIndex((binding) => binding.address === request.hit.check);

export const createHitsInSourceOrder = (
  request: BindingOrder & { readonly hits: readonly CheckHit[] },
): readonly CheckHit[] =>
  request.hits.toSorted(
    (left, right) =>
      left.anchor.line - right.anchor.line ||
      left.anchor.column - right.anchor.column ||
      mapHitToRank({ bindings: request.bindings, hit: left }) -
        mapHitToRank({ bindings: request.bindings, hit: right }),
  );
