import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { compareCodeUnits } from "../../../domain/code-unit-order.ts";
import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import {
  type AddressedCheck,
  mapCheckToAddressText,
} from "../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { readClauseEntry } from "../../../domain/rule-set/upgrade/clause-address.ts";
import {
  readVersionOneNames,
  VERSION_ONE_NAMES_SEGMENTS,
} from "../../upgrade/version-one-names/version-one-names.ts";

const compareAddresses = (left: AddressedCheck, right: AddressedCheck): number =>
  compareCodeUnits({
    left: mapCheckToAddressText({ check: left }),
    right: mapCheckToAddressText({ check: right }),
  });

export const readInstallChecks = (request: {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly installRoot: AbsolutePath;
  readonly clause: ClauseAddress;
}): Result<readonly AddressedCheck[], CatalogueReadFailure> => {
  const names = readVersionOneNames({
    fileText: request.fileText,
    path: request.path.join({ segments: [request.installRoot, ...VERSION_ONE_NAMES_SEGMENTS] }),
    ruleSet: TOOL_RULE_SET,
  });
  if (names.outcome === "failed") {
    return names;
  }
  const named = readClauseEntry({ index: names.value.namedClauses, clause: request.clause });
  return {
    outcome: "ok",
    value: named?.kind === "mechanical" ? named.checks.toSorted(compareAddresses) : [],
  };
};
