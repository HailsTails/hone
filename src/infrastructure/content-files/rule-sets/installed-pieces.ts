import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import {
  checkAddressOfNames,
  type CheckAddressText,
  type CheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { clauseAddressText, TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  checksNamedFor,
  readVersionOneNames,
  VERSION_ONE_NAMES_SEGMENTS,
  type VersionOneNames,
} from "../../disciplines-file/version-one-names.ts";
import { readNamedPiece, type NamedPiece } from "../../engines/named-piece.ts";
import type { CatalogueFile } from "../symptom-catalogues/symptom-catalogue-wire.ts";

type InstallFiles = {
  readonly fileText: FileTextPort;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: AbsolutePath;
};

type InstalledPiece = {
  readonly check: CheckAddressText;
  readonly mechanism: EngineId;
  readonly examplesPath: string;
  readonly piece: NamedPiece;
};

type InstallPieceRead = Result<InstalledPiece | undefined, VersionTwoLoadFailure>;

export const installedNamesPathOf = (request: Omit<InstallFiles, "fileText">): string =>
  request.path.join({ segments: [request.installRoot, ...VERSION_ONE_NAMES_SEGMENTS] });

export const readInstalledNames = (
  request: InstallFiles,
): Result<VersionOneNames, VersionTwoLoadFailure> =>
  readVersionOneNames({
    fileText: request.fileText,
    path: installedNamesPathOf(request),
    ruleSet: TOOL_RULE_SET,
  });

const installedPieceOf = (
  request: InstallFiles & CheckNames & { readonly mechanism: EngineId },
): InstallPieceRead => {
  const location = { ...request, ruleSetRoot: request.installRoot };
  const piece = readNamedPiece(location);
  if (piece.outcome === "failed") {
    return piece.error.kind === "piece-missing" ? { outcome: "ok", value: undefined } : piece;
  }
  return {
    outcome: "ok",
    value: {
      check: checkAddressOfNames(request),
      mechanism: request.mechanism,
      examplesPath: piece.value.examplesPath,
      piece: piece.value,
    },
  };
};

const firstPieceFrom = (
  request: InstallFiles & {
    readonly checks: readonly CheckNames[];
    readonly mechanism: EngineId;
  },
): InstallPieceRead => {
  const [check, ...remaining] = request.checks;
  if (check === undefined) {
    return { outcome: "ok", value: undefined };
  }
  const held = installedPieceOf({ ...request, ...check });
  return held.outcome === "failed" || held.value !== undefined
    ? held
    : firstPieceFrom({ ...request, checks: remaining });
};

export const firstInstalledPieceFor = (
  request: InstallFiles & {
    readonly names: Pick<VersionOneNames, "namedClauses">;
    readonly clause: ClauseAddress;
    readonly mechanism: EngineId;
  },
): InstallPieceRead => firstPieceFrom({ ...request, checks: checksNamedFor(request) });

export const installedPiecesFor = (
  request: InstallFiles & {
    readonly names: Pick<VersionOneNames, "namedClauses">;
    readonly clause: ClauseAddress;
    readonly mechanisms: readonly EngineId[];
  },
): Result<readonly InstalledPiece[], VersionTwoLoadFailure> => {
  const held = everyOk({
    entries: request.mechanisms,
    resolve: (mechanism) => firstInstalledPieceFor({ ...request, mechanism }),
  });
  return held.outcome === "failed"
    ? held
    : { outcome: "ok", value: held.value.filter((piece) => piece !== undefined) };
};

const mapFormToPointedCheck = (
  request: InstallFiles & {
    readonly form: string;
    readonly check: CheckNames;
    readonly implementation: CheckNames;
    readonly declarationPath: string;
  },
): Result<CheckNames, VersionTwoLoadFailure> => {
  const pointer = installedPieceOf({ ...request, ...request.check, mechanism: "walker" });
  if (pointer.outcome === "failed") {
    return pointer;
  }
  const pointsHere =
    pointer.value !== undefined &&
    checkAddressOfNames(pointer.value.piece.implementation) ===
      checkAddressOfNames(request.implementation);
  return pointsHere
    ? { outcome: "ok", value: request.check }
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.declarationPath,
          detail: `form ${request.form} names unregistered check ${checkAddressOfNames(request.check)}`,
        },
      };
};

export type PieceSights = {
  readonly clauses: CatalogueFile["clauses"];
  readonly checkForms: ReadonlyMap<CheckAddressText, readonly string[]>;
};

type PieceForm = readonly [string, CheckNames];

type ClaimedPiece = {
  readonly clause: CatalogueFile["clauses"][number];
  readonly forms: readonly PieceForm[];
};

const createCheckForms = (
  forms: readonly PieceForm[],
): ReadonlyMap<CheckAddressText, readonly string[]> => {
  const addresses = new Set(forms.map(([, check]) => checkAddressOfNames(check)));
  return new Map(
    [...addresses].map((address) => [
      address,
      forms.filter(([, check]) => checkAddressOfNames(check) === address).map(([form]) => form),
    ]),
  );
};

export const readPieceSights = (
  request: InstallFiles & {
    readonly names: Pick<VersionOneNames, "clauses" | "claimsPieceForms" | "namedClauses">;
  },
): Result<PieceSights, VersionTwoLoadFailure> => {
  const claimed = everyOk({
    entries: request.names.claimsPieceForms,
    resolve: (clause): Result<ClaimedPiece, VersionTwoLoadFailure> => {
      const first = firstInstalledPieceFor({ ...request, clause, mechanism: "walker" });
      if (first.outcome === "failed") {
        return first;
      }
      const forms = Object.entries(first.value?.piece.forms ?? {});
      if (first.value === undefined || forms.length === 0) {
        return {
          outcome: "failed",
          error: {
            kind: "rule-set-invalid",
            path: installedNamesPathOf(request),
            detail: `no piece declares the forms of ${clauseAddressText({ address: clause })}`,
          },
        };
      }
      const names = new Set(
        checksNamedFor({ names: request.names, clause }).map(checkAddressOfNames),
      );
      const clauseForms = forms.filter(([, check]) => names.has(checkAddressOfNames(check)));
      const { implementation, declarationPath } = first.value.piece;
      const pointed = everyOk({
        entries: forms.filter(([, check]) => !names.has(checkAddressOfNames(check))),
        resolve: ([form, check]) =>
          mapFormToPointedCheck({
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
          clause: {
            clause,
            sight: {
              kind: "symptom-by-form",
              forms: clauseForms.map(([form, { symptom }]) => ({ form, symptom })),
            },
          },
          forms,
        },
      };
    },
  });
  return claimed.outcome === "failed"
    ? claimed
    : {
        outcome: "ok",
        value: {
          clauses: [...request.names.clauses, ...claimed.value.map(({ clause }) => clause)],
          checkForms: createCheckForms(claimed.value.flatMap(({ forms }) => forms)),
        },
      };
};
