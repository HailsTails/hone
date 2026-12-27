import {
  CHECK_ADDRESS_SEPARATOR,
  type CheckAddressText,
} from "../../../src/domain/language-layer/check-address-text.ts";
import type {
  CatalogueFile,
  SymptomWire,
} from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";

export type CheckToday = "reuse" | "partial" | "only review" | "review" | "new";

export const mapSymptomToCheckToday = (request: {
  readonly file: CatalogueFile;
  readonly reviewOnlyChecks: readonly CheckAddressText[];
  readonly symptom: SymptomWire;
}): CheckToday => {
  const { symptom } = request;
  const checks = request.file.checks.filter((check) => check.symptom === symptom.name);
  if (checks.length > 0) {
    return checks.every((check) => check.misses !== undefined) ? "partial" : "reuse";
  }
  if (symptom.seenBy[0] === "person") {
    return "only review";
  }
  return request.reviewOnlyChecks.some((address) =>
    address.startsWith(`${symptom.name}${CHECK_ADDRESS_SEPARATOR}`),
  )
    ? "review"
    : "new";
};
