import type { FileRemovalPort } from "../../../../../application/ports/file-system/file-removal-port.ts";
import type { ProjectedFileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { type LinesReader, createLinesReader } from "../lint-findings/source-lines.ts";
import {
  type PackageScriptsReader,
  createPackageScriptsReader,
} from "../native-exceptions/package-script-scanner.ts";
import {
  type SuppressionsReader,
  createSuppressionsReader,
} from "../native-exceptions/suppressions-scanner.ts";
import { type ProjectionFiles, createProjectionFiles } from "../projection/projection.ts";

export type ChecksRepository = {
  readonly projectionFiles: ProjectionFiles;
  readonly packageScriptsAt: PackageScriptsReader;
  readonly suppressionsAt: SuppressionsReader;
  readonly sourceLines: LinesReader;
};

export const createChecksRepository = (request: {
  readonly fileText: ProjectedFileTextPort;
  readonly fileRemoval: FileRemovalPort;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
}): ChecksRepository => ({
  projectionFiles: createProjectionFiles(request),
  packageScriptsAt: createPackageScriptsReader(request),
  suppressionsAt: createSuppressionsReader(request),
  sourceLines: createLinesReader(request),
});
