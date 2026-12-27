import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { CheckBinding } from "../runner/check-binding.ts";
import type { ConventionKey } from "./conventions.ts";

export const createConventionReaders = (request: {
  readonly checks: readonly Pick<CheckBinding, "address" | "conventions">[];
  readonly convention: ConventionKey;
}): ReadonlySet<CheckAddressText> =>
  new Set(
    request.checks
      .filter(({ conventions }) => conventions?.includes(request.convention) === true)
      .map(({ address }) => address),
  );
