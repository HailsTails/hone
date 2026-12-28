import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { NamedCheckExamplesRepository } from "../../src/application/ports/rule-set/named-check-examples.ts";
import { gatheredOutcomes } from "../../src/domain/gathered-outcomes.ts";
import {
  checkAddressOfNames,
  checkNamesOf,
  type CheckAddressText,
} from "../../src/domain/language-layer/check-address-text.ts";
import { mapCatalogueToEngineChecks } from "../../src/domain/language-layer/engine-checks.ts";
import type { LoadFailure } from "../../src/domain/report/load-failure.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import { DEFAULT_TEST_FILES } from "../../src/domain/settings/test-files.ts";
import { createNamedCheckExamplesRepository } from "../../src/infrastructure/content-files/rule-sets/named-check-examples.ts";
import { shippedCataloguesOf } from "../../src/infrastructure/content-files/symptom-catalogues/shipped-catalogues.ts";
import { readNamedPiece } from "../../src/infrastructure/engines/named-piece.ts";
import { mapFileToCheckScopes } from "../../src/infrastructure/engines/protocol/check-scope/source-scope.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";

const checkWalkerScopeExample = (request: {
  readonly check: CheckAddressText;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly installRoot: AbsolutePath;
  readonly ruleSetRoot: AbsolutePath;
  readonly examples: NamedCheckExamplesRepository;
}): Result<readonly CheckAddressText[], LoadFailure> => {
  const { check, examples } = request;
  const names = checkNamesOf({ text: check });
  if (names === undefined) {
    return { outcome: "failed", error: { kind: "unknown-clause", address: check } };
  }
  const piece = readNamedPiece({ ...request, ...names, mechanism: "walker" });
  if (piece.outcome === "failed") return piece;

  const { scope, implementation } = piece.value;
  if (scope === undefined || checkAddressOfNames(implementation) !== check) {
    return { outcome: "ok", value: [] };
  }
  const loaded = examples.read({ ...request, engine: "walker" });
  if (loaded.outcome === "failed") return loaded;

  const hasOutsideScopeExample = loaded.value.examples.some(({ expectedLines, fileName }) => {
    const scopes = mapFileToCheckScopes({ file: fileName, testFiles: DEFAULT_TEST_FILES });
    return expectedLines.length === 0 && scopes.length > 0 && !scopes.includes(scope);
  });
  return { outcome: "ok", value: hasOutsideScopeExample ? [] : [check] };
};

export const findWalkerPiecesMissingOutsideScopeExample = (
  installRoot: AbsolutePath,
): Result<readonly CheckAddressText[], LoadFailure> => {
  const path = createDefaultPathPort({});
  const fileText = createDefaultFileTextPort({});
  const catalogue = shippedCataloguesOf({
    installRoot,
    path,
    fileText,
    directory: createDefaultDirectoryPort({}),
  });
  if (catalogue.outcome === "failed") return catalogue;

  const examples = createNamedCheckExamplesRepository({ fileText, path });
  const checks = catalogue.value.flatMap(({ catalogue }) =>
    mapCatalogueToEngineChecks({ checks: catalogue.checks, engine: "walker" }),
  );
  return gatheredOutcomes({
    outcomes: checks.map((check) =>
      checkWalkerScopeExample({
        check,
        fileText,
        path,
        installRoot,
        ruleSetRoot: installRoot,
        examples,
      }),
    ),
  });
};
