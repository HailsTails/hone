import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { Held } from "../../../application/ports/upgrade/rule-set-files.ts";
import type {
  ClauseDefinition,
  DisciplineFile,
} from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type { VersionOneCatalogueReadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { readClauseEntries } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { DisciplineId } from "../../../domain/rule-set/upgrade/version-one-identifier-types.ts";
import { VERSION_ONE_ENGINE_IDS } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import type { VersionOneRuleSetFault } from "../../../domain/rule-set/upgrade/version-one-rule-set-fault.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  createInstalledNamesPath,
  readInstalledClausePieces,
  readInstalledNames,
} from "../version-one-clauses/clause-pieces.ts";
import type { NamedClause, VersionOneNames } from "../version-one-names/version-one-names.ts";
import { readClauseCases } from "./clause-cases.ts";
import { readVersionOneJson } from "./version-one-json.ts";

type InstallSource = {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly installRoot: AbsolutePath;
  readonly discipline: DisciplineId;
};

type MechanicalClause = Extract<ClauseDefinition, { readonly kind: "mechanical" }>;

const createRuleSetInvalid = (request: {
  readonly path: string;
  readonly fault: VersionOneRuleSetFault;
}): { readonly outcome: "failed"; readonly error: VersionOneCatalogueReadFailure } => ({
  outcome: "failed",
  error: { kind: "rule-set-invalid", path: request.path, fault: request.fault },
});

const readPieceCases = (
  request: InstallSource & {
    readonly clause: ClauseAddress;
    readonly examplesPaths: readonly string[];
    readonly namesPath: string;
  },
): Result<MechanicalClause["cases"], VersionOneCatalogueReadFailure> => {
  const path = request.examplesPaths.find(
    (path) => request.fileText.exists({ path }) === "present",
  );
  if (path === undefined) {
    return createRuleSetInvalid({
      path: request.namesPath,
      fault: { kind: "clause-without-examples", clause: request.clause },
    });
  }
  const document = readVersionOneJson({ fileText: request.fileText, path });
  if (document.outcome === "failed") {
    return document;
  }
  const cases = readClauseCases({ document: document.value });
  return cases.outcome === "ok"
    ? cases
    : createRuleSetInvalid({
        path,
        fault: { kind: "clause-cases-refused", faults: cases.error },
      });
};

const readClauseDefinition = (
  request: InstallSource & {
    readonly named: NamedClause;
    readonly names: VersionOneNames;
    readonly namesPath: string;
  },
): Result<ClauseDefinition, VersionOneCatalogueReadFailure> => {
  const { named } = request;
  if (named.kind === "judgement") {
    return {
      outcome: "ok",
      value: { kind: "judgement", id: named.clause.clause, enforcedBy: "review" },
    };
  }
  const running = readInstalledClausePieces({
    ...request,
    clause: named.clause,
    mechanisms: VERSION_ONE_ENGINE_IDS,
  });
  if (running.outcome === "failed") {
    return running;
  }
  if (running.value.length === 0) {
    return createRuleSetInvalid({
      path: request.namesPath,
      fault: { kind: "clause-without-piece", clause: named.clause },
    });
  }
  const cases = readPieceCases({
    ...request,
    clause: named.clause,
    examplesPaths: running.value.map((piece) => piece.examplesPath),
  });
  return cases.outcome === "failed"
    ? cases
    : {
        outcome: "ok",
        value: {
          kind: "mechanical",
          id: named.clause.clause,
          mechanisms: running.value.map((piece) => piece.engine),
          anchor: named.anchor,
          exceptions: "allowed",
          cases: cases.value,
        },
      };
};

export const readInstallDiscipline = (
  request: InstallSource,
): Result<Held<DisciplineFile>, VersionOneCatalogueReadFailure> => {
  const namesPath = createInstalledNamesPath(request);
  const names = readInstalledNames(request);
  if (names.outcome === "failed") {
    return names;
  }
  const named = readClauseEntries({ index: names.value.namedClauses }).filter(
    (entry) => entry.clause.discipline === request.discipline,
  );
  if (named.length === 0) {
    return { outcome: "ok", value: { held: "absent" } };
  }
  const clauses = everyOk({
    entries: named,
    resolve: (entry) =>
      readClauseDefinition({ ...request, named: entry, names: names.value, namesPath }),
  });
  return clauses.outcome === "failed"
    ? clauses
    : {
        outcome: "ok",
        value: {
          held: "present",
          file: { version: 1, id: request.discipline, clauses: clauses.value },
        },
      };
};
