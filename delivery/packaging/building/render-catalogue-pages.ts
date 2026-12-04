import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import { catalogueClausesOf } from "../../../src/infrastructure/content-files/rule-sets/installed-pieces.ts";
import { createEngineBindingsRepository } from "../../../src/infrastructure/engines/piece-engines.ts";
import { cataloguePagesOf } from "../catalogue-pages/catalogue-pages.ts";
import { createPackageFailure } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";

export const renderCataloguePages = (request: {
  readonly ports: { readonly path: PathPort; readonly fileText: FileTextPort };
  readonly packageRoot: string;
  readonly copied: readonly PackageFile[];
}): Result<readonly PackageFile[], string> => {
  const sourceRoot = request.ports.path.resolve({ path: request.packageRoot });
  if (sourceRoot.outcome === "failed") {
    return createPackageFailure({
      label: "resolve the package root",
      detail: sourceRoot.error.path,
    });
  }
  const pages = cataloguePagesOf({
    files: request.copied,
    engineBindings: createEngineBindingsRepository({
      fileText: request.ports.fileText,
      path: request.ports.path,
      ruleSetRoot: sourceRoot.value,
      installRoot: sourceRoot.value,
    }),
    clauses: {
      read: ({ names }) =>
        catalogueClausesOf({
          fileText: request.ports.fileText,
          path: request.ports.path,
          installRoot: sourceRoot.value,
          names,
        }),
    },
    path: request.ports.path,
  });
  return pages.outcome === "failed"
    ? createPackageFailure({ label: "render the catalogue pages", detail: pages.error })
    : pages;
};
