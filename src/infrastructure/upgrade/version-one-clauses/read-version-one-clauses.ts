import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type {
  VersionOneClause,
  VersionOneSight,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/clause-address-types.ts";
import {
  type ClauseIndex,
  createMemberClauseIndex,
  readClauseEntry,
} from "../../../domain/rule-set/clause-address.ts";
import { readPieceSights } from "../../content-files/rule-sets/installed-pieces.ts";
import type { CatalogueFile } from "../../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import {
  readRuleSetVersionOneNames,
  type VersionOneNames,
} from "../../disciplines-file/version-one-names.ts";

type SightEntry = CatalogueFile["clauses"][number];

const mapSightToVersionOne = (request: {
  readonly sight: SightEntry["sight"];
  readonly ruleSet: RuleSetIdentity;
}): VersionOneSight => {
  const { sight, ruleSet } = request;
  switch (sight.kind) {
    case "one-symptom":
      return { kind: "one-symptom", symptom: { ruleSet, name: sight.symptom } };
    case "symptom-by-form":
      return {
        kind: "symptom-by-form",
        forms: sight.forms.map(({ form, symptom }) => ({
          form,
          symptom: { ruleSet, name: symptom },
        })),
      };
    case "method":
    case "outside-the-cases":
      return { kind: "sees-no-symptom" };
  }
};

const mapEntryToVersionOneClause = (request: {
  readonly entry: SightEntry;
  readonly names: Pick<VersionOneNames, "namedClauses">;
  readonly ruleSet: RuleSetIdentity;
}): VersionOneClause => {
  const { entry, ruleSet } = request;
  const named = readClauseEntry({ index: request.names.namedClauses, clause: entry.clause });
  return {
    clause: entry.clause,
    sight: mapSightToVersionOne({ sight: entry.sight, ruleSet }),
    checks:
      named?.kind === "mechanical"
        ? named.checks.map((check) => ({
            name: check.name,
            symptom: { ruleSet, name: check.symptom.name },
          }))
        : [],
  };
};

export const readVersionOneClauses = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly ruleSet: RuleSetIdentity;
}): Result<ClauseIndex<VersionOneClause>, UpgradeReadFailure> => {
  const names = readRuleSetVersionOneNames(request);
  if (names.outcome === "failed") {
    return names;
  }
  const sights = readPieceSights({
    ...request,
    installRoot: request.ruleSetRoot,
    names: names.value,
  });
  return sights.outcome === "failed"
    ? sights
    : {
        outcome: "ok",
        value: createMemberClauseIndex({
          members: sights.value.map((entry) =>
            mapEntryToVersionOneClause({ entry, names: names.value, ruleSet: request.ruleSet }),
          ),
        }),
      };
};
