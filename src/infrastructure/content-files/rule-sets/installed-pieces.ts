import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import {
  mapCheckNamesToAddressText,
  type CheckAddressText,
  type CheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { readNamedPiece, type NamedPiece } from "../../engines/named-piece.ts";

export type InstallFiles = {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: AbsolutePath;
};

export type PieceFiles = InstallFiles & { readonly ruleSetRoot: AbsolutePath };

export type InstalledPiece = {
  readonly check: CheckAddressText;
  readonly mechanism: EngineId;
  readonly examplesPath: string;
  readonly piece: NamedPiece;
};

export type InstallPieceRead = Result<InstalledPiece | undefined, CatalogueReadFailure>;

export const readCheckPiece = (
  request: PieceFiles & CheckNames & { readonly mechanism: EngineId },
): InstallPieceRead => {
  const piece = readNamedPiece(request);
  if (piece.outcome === "failed") {
    const { error } = piece;
    return error.kind === "check-missing"
      ? { outcome: "ok", value: undefined }
      : { outcome: "failed", error };
  }
  return {
    outcome: "ok",
    value: {
      check: mapCheckNamesToAddressText(request),
      mechanism: request.mechanism,
      examplesPath: piece.value.examplesPath,
      piece: piece.value,
    },
  };
};

export const readCheckForms = (
  request: PieceFiles & { readonly check: CheckNames },
): Result<readonly string[], CatalogueReadFailure> => {
  const installed = readCheckPiece({ ...request, ...request.check, mechanism: "walker" });
  if (installed.outcome === "failed") {
    return installed;
  }
  const address = mapCheckNamesToAddressText(request.check);
  return {
    outcome: "ok",
    value: Object.entries(installed.value?.piece.forms ?? {})
      .filter(([, check]) => mapCheckNamesToAddressText(check) === address)
      .map(([form]) => form),
  };
};
