import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import {
  mapCheckNamesToAddressText,
  type CheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  type InstallFiles,
  type InstallPieceRead,
  type InstalledPiece,
  type PieceFiles,
  readCheckPiece,
} from "../../content-files/rule-sets/installed-pieces.ts";
import type { CatalogueFile } from "../../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import {
  locateVersionOneNames,
  mapClauseToNamedChecks,
  readVersionOneNames,
  VERSION_ONE_NAMES_SEGMENTS,
  type VersionOneNames,
} from "../version-one-names/version-one-names.ts";

export const createInstalledNamesPath = (request: Omit<InstallFiles, "fileText">): string =>
  request.path.join({ segments: [request.installRoot, ...VERSION_ONE_NAMES_SEGMENTS] });

export const readInstalledNames = (
  request: InstallFiles,
): Result<VersionOneNames, CatalogueReadFailure> =>
  readVersionOneNames({
    fileText: request.fileText,
    path: createInstalledNamesPath(request),
    ruleSet: TOOL_RULE_SET,
  });

const readFirstCheckPiece = (
  request: PieceFiles & {
    readonly checks: readonly CheckNames[];
    readonly mechanism: EngineId;
  },
): InstallPieceRead => {
  const [check, ...remaining] = request.checks;
  if (check === undefined) {
    return { outcome: "ok", value: undefined };
  }
  const held = readCheckPiece({ ...request, ...check });
  return held.outcome === "failed" || held.value !== undefined
    ? held
    : readFirstCheckPiece({ ...request, checks: remaining });
};

export const readClausePiece = (
  request: PieceFiles & {
    readonly names: Pick<VersionOneNames, "namedClauses">;
    readonly clause: ClauseAddress;
    readonly mechanism: EngineId;
  },
): InstallPieceRead => readFirstCheckPiece({ ...request, checks: mapClauseToNamedChecks(request) });

export const readInstalledClausePieces = (
  request: InstallFiles & {
    readonly names: Pick<VersionOneNames, "namedClauses">;
    readonly clause: ClauseAddress;
    readonly mechanisms: readonly EngineId[];
  },
): Result<readonly InstalledPiece[], CatalogueReadFailure> => {
  const held = everyOk({
    entries: request.mechanisms,
    resolve: (mechanism) =>
      readClausePiece({ ...request, ruleSetRoot: request.installRoot, mechanism }),
  });
  return held.outcome === "failed"
    ? held
    : { outcome: "ok", value: held.value.filter((piece) => piece !== undefined) };
};

const refuseUnpointedForm = (
  request: PieceFiles & {
    readonly form: string;
    readonly check: CheckNames;
    readonly implementation: CheckNames;
    readonly declarationPath: string;
  },
): Result<undefined, CatalogueReadFailure> => {
  const pointer = readCheckPiece({ ...request, ...request.check, mechanism: "walker" });
  if (pointer.outcome === "failed") {
    return pointer;
  }
  const pointsHere =
    pointer.value !== undefined &&
    mapCheckNamesToAddressText(pointer.value.piece.implementation) ===
      mapCheckNamesToAddressText(request.implementation);
  return pointsHere
    ? { outcome: "ok", value: undefined }
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.declarationPath,
          detail: {
            kind: "form-check-unregistered",
            form: request.form,
            check: mapCheckNamesToAddressText(request.check),
          },
        },
      };
};

export const readPieceSights = (
  request: PieceFiles & {
    readonly names: Pick<VersionOneNames, "clauses" | "claimsPieceForms" | "namedClauses">;
  },
): Result<CatalogueFile["clauses"], CatalogueReadFailure> => {
  const claimed = everyOk({
    entries: request.names.claimsPieceForms,
    resolve: (clause): Result<CatalogueFile["clauses"][number], CatalogueReadFailure> => {
      const first = readClausePiece({ ...request, clause, mechanism: "walker" });
      if (first.outcome === "failed") {
        return first;
      }
      const forms = Object.entries(first.value?.piece.forms ?? {});
      if (first.value === undefined || forms.length === 0) {
        return {
          outcome: "failed",
          error: {
            kind: "rule-set-invalid",
            path: request.path.join({
              segments: [request.ruleSetRoot, ...locateVersionOneNames(request)],
            }),
            fault: { kind: "clause-without-forms", clause },
          },
        };
      }
      const names = new Set(
        mapClauseToNamedChecks({ names: request.names, clause }).map(mapCheckNamesToAddressText),
      );
      const clauseForms = forms.filter(([, check]) => names.has(mapCheckNamesToAddressText(check)));
      const { implementation, declarationPath } = first.value.piece;
      const pointed = everyOk({
        entries: forms.filter(([, check]) => !names.has(mapCheckNamesToAddressText(check))),
        resolve: ([form, check]) =>
          refuseUnpointedForm({
            ...request,
            form,
            check,
            implementation,
            declarationPath,
          }),
      });
      if (pointed.outcome === "failed") {
        return pointed;
      }
      return {
        outcome: "ok",
        value: {
          clause,
          sight: {
            kind: "symptom-by-form",
            forms: clauseForms.map(([form, { symptom }]) => ({ form, symptom })),
          },
        },
      };
    },
  });
  return claimed.outcome === "failed"
    ? claimed
    : { outcome: "ok", value: [...request.names.clauses, ...claimed.value] };
};
