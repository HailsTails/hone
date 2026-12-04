import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import { everyOk } from "../../../src/domain/settings/every-ok.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { BuiltPackage } from "./built-package.ts";
import { createPackageFailure } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";

type WritePorts = {
  readonly path: Pick<PathPort, "join" | "directoryOf">;
  readonly fileText: Pick<FileTextPort, "write">;
  readonly scratch: Pick<ScratchFilesPort, "removeTree" | "makeDirectory">;
};

const writeFile = (request: {
  readonly ports: WritePorts;
  readonly outputRoot: string;
  readonly file: PackageFile;
}): Result<string, string> => {
  const target = request.ports.path.join({
    segments: [request.outputRoot, ...request.file.path.split("/")],
  });
  const directory = request.ports.scratch.makeDirectory({
    path: request.ports.path.directoryOf({ path: target }),
  });
  if (directory.outcome === "failed") {
    return createPackageFailure({
      label: `create the folder of ${request.file.path}`,
      detail: directory.error.detail,
    });
  }
  const written = request.ports.fileText.write({ path: target, text: request.file.text });
  return written.outcome === "failed"
    ? createPackageFailure({ label: `write ${request.file.path}`, detail: written.error.detail })
    : { outcome: "ok", value: request.file.path };
};

export const writePackage = (request: {
  readonly ports: WritePorts;
  readonly outputRoot: string;
  readonly files: readonly PackageFile[];
}): Result<BuiltPackage, string> => {
  const cleared = request.ports.scratch.removeTree({ path: request.outputRoot });
  if (cleared.outcome === "failed") {
    return createPackageFailure({
      label: `clear ${request.outputRoot}`,
      detail: cleared.error.detail,
    });
  }
  const written = everyOk({
    entries: request.files,
    resolve: (file) => writeFile({ ...request, file }),
  });
  return written.outcome === "failed"
    ? written
    : {
        outcome: "ok",
        value: { outputRoot: request.outputRoot, files: [...written.value].sort() },
      };
};
