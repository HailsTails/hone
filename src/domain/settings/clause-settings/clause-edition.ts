import type { Result } from "../../result.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { clauseAddressText } from "../../rule-set/clause-address.ts";
import type { ClauseEditions, Edition } from "../../rule-set/edition-types.ts";
import type { ReadonlyJsonValue } from "../json-values/json-value.ts";
import { RESERVED_EDITION_SETTING } from "./edition-pin.ts";

export const CHECK_EDITIONS = ["pinned", "latest"] as const;

export type CheckEditions = (typeof CHECK_EDITIONS)[number];

const UNPINNED_EDITIONS: Readonly<Record<CheckEditions, (editions: ClauseEditions) => Edition>> = {
  pinned: (editions) => editions.default,
  latest: (editions) => editions.latest,
};

export const settledClauseEdition = (request: {
  readonly address: ClauseAddress;
  readonly editions: ClauseEditions;
  readonly pin: ReadonlyJsonValue | undefined;
  readonly checkEditions: CheckEditions;
}): Result<Edition, string> => {
  if (request.pin === undefined) {
    return { outcome: "ok", value: UNPINNED_EDITIONS[request.checkEditions](request.editions) };
  }
  const pinned = request.editions.declared.find((edition) => edition === request.pin);
  if (pinned !== undefined) {
    return { outcome: "ok", value: pinned };
  }
  return {
    outcome: "failed",
    error: `clauseSettings for ${clauseAddressText({ address: request.address })}: ${RESERVED_EDITION_SETTING} must be one of ${request.editions.declared.map((edition) => JSON.stringify(edition)).join(", ")}`,
  };
};
