import type { ReadonlyJsonValue } from "../../json-values/json-value.ts";
import type { Result } from "../../result.ts";
import type { DeclaredEditions, Edition } from "../../rule-set/edition-types.ts";
import type { EditionUndeclared } from "./check-setting-refusal.ts";

export const CHECK_EDITIONS = ["pinned", "latest"] as const;

export type CheckEditions = (typeof CHECK_EDITIONS)[number];

const UNPINNED_EDITIONS: Readonly<Record<CheckEditions, (editions: DeclaredEditions) => Edition>> =
  {
    pinned: (editions) => editions.default,
    latest: (editions) => editions.latest,
  };

type EditionsRequest = {
  readonly editions: DeclaredEditions;
  readonly checkEditions: CheckEditions;
};

export const createUnpinnedEdition = (request: EditionsRequest): Edition =>
  UNPINNED_EDITIONS[request.checkEditions](request.editions);

export const createSettledEdition = (
  request: EditionsRequest & { readonly pin: ReadonlyJsonValue | undefined },
): Result<Edition, EditionUndeclared> => {
  if (request.pin === undefined) {
    return { outcome: "ok", value: createUnpinnedEdition(request) };
  }
  const { declared } = request.editions;
  const pinned = declared.find((edition) => edition === request.pin);
  return pinned === undefined
    ? { outcome: "failed", error: { kind: "edition-undeclared", declared } }
    : { outcome: "ok", value: pinned };
};
