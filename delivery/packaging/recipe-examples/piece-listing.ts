import type { DirectoryPort } from "../../../src/application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../src/domain/gathered-outcomes.ts";
import {
  mapCheckToAddressText,
  createCheckNames,
} from "../../../src/domain/language-layer/check-address-text.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { EngineId } from "../../../src/domain/rule-set/identifier-types.ts";
import { createEnginesFolderSegments } from "../../../src/infrastructure/content-files/rule-sets/piece-folder.ts";
import { ENGINE_REGISTRY } from "../../../src/infrastructure/engines/engine-registry.ts";
import { readNamedPiece } from "../../../src/infrastructure/engines/named-piece.ts";
import type { ListedPiece } from "./listed-piece.ts";
import type { RecipeExampleFailure } from "./recipe-example-failure.ts";

type PieceFolders = {
  readonly repoRoot: string;
  readonly directory: Pick<DirectoryPort, "list">;
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: Pick<PathPort, "join" | "resolve">;
};

const PIECE_FILE = "piece.json";

const listFolders = (
  request: PieceFolders & { readonly segments: readonly string[] },
): Result<readonly string[], RecipeExampleFailure> => {
  const folder = request.path.resolve({ path: request.path.join(request) });
  if (folder.outcome === "failed") {
    return { outcome: "failed", error: { kind: "folder-unresolved", failure: folder.error } };
  }
  const entries = request.directory.list({ path: folder.value });
  return entries.outcome === "failed"
    ? { outcome: "failed", error: { kind: "folder-unlisted", failure: entries.error } }
    : {
        outcome: "ok",
        value: entries.value.flatMap(({ name, kind }) => (kind === "directory" ? [name] : [])),
      };
};

const readListedPiece = (
  request: PieceFolders & {
    readonly engine: EngineId;
    readonly symptom: string;
    readonly check: string;
  },
): Result<ListedPiece, RecipeExampleFailure> => {
  const { engine, repoRoot } = request;
  const check = mapCheckToAddressText({
    check: { name: request.check, symptom: { name: request.symptom } },
  });
  const names = createCheckNames({ symptom: request.symptom, check: request.check });
  if (names === undefined) {
    return { outcome: "failed", error: { kind: "not-a-check-address", check } };
  }
  const piece = readNamedPiece({
    ...request,
    ...names,
    installRoot: repoRoot,
    ruleSetRoot: repoRoot,
    mechanism: engine,
  });
  return piece.outcome === "failed"
    ? { outcome: "failed", error: { kind: "piece-unread", check, engine, failure: piece.error } }
    : { outcome: "ok", value: { engine, check, editions: piece.value.editions.declared } };
};

const readPiecesOfSymptom = (
  request: PieceFolders & {
    readonly engine: EngineId;
    readonly symptom: string;
    readonly symptomSegments: readonly string[];
  },
): Result<readonly ListedPiece[], RecipeExampleFailure> => {
  const checks = listFolders({ ...request, segments: request.symptomSegments });
  if (checks.outcome === "failed") {
    return checks;
  }
  const pieces = checks.value.filter(
    (check) =>
      request.fileText.exists({
        path: request.path.join({ segments: [...request.symptomSegments, check, PIECE_FILE] }),
      }) === "present",
  );
  return gatheredOutcomes({
    outcomes: pieces.map((check) =>
      listedOutcome({ outcome: readListedPiece({ ...request, check }) }),
    ),
  });
};

const readPiecesOfEngine = (
  request: PieceFolders & { readonly engine: EngineId },
): Result<readonly ListedPiece[], RecipeExampleFailure> => {
  const { engine, repoRoot } = request;
  const segments = [
    repoRoot,
    ...createEnginesFolderSegments({ ruleSetRoot: repoRoot, installRoot: repoRoot }),
    engine,
  ];
  const symptoms = listFolders({ ...request, segments });
  return symptoms.outcome === "failed"
    ? symptoms
    : gatheredOutcomes({
        outcomes: symptoms.value.map((symptom) =>
          readPiecesOfSymptom({ ...request, symptom, symptomSegments: [...segments, symptom] }),
        ),
      });
};

export const readListedPieces = (
  request: PieceFolders,
): Result<readonly ListedPiece[], RecipeExampleFailure> =>
  gatheredOutcomes({
    outcomes: ENGINE_REGISTRY.map(({ name }) => readPiecesOfEngine({ ...request, engine: name })),
  });
