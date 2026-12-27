import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { type Built, createBuiltList, createFileStepFailure } from "./build-result.ts";

export type OutputFile = { readonly path: string; readonly text: string };

export type BuiltPackage = { readonly outputRoot: string; readonly files: readonly string[] };

export type PackageOutputPorts = {
  readonly path: PathPort;
  readonly clearOutput: ScratchFilesPort["removeTree"];
  readonly makeOutputFolder: ScratchFilesPort["makeDirectory"];
  readonly writeOutput: FileTextPort["write"];
};

type OutputContext = PackageOutputPorts & { readonly outputRoot: string };

const writeOutputFile = (request: {
  readonly context: OutputContext;
  readonly file: OutputFile;
}): Built<string> => {
  const target = request.context.path.join({
    segments: [request.context.outputRoot, ...request.file.path.split("/")],
  });
  const directory = request.context.makeOutputFolder({
    path: request.context.path.directoryOf({ path: target }),
  });
  if (directory.outcome === "failed") {
    return createFileStepFailure({
      step: "create-folder",
      path: request.file.path,
      detail: directory.error.detail,
    });
  }
  const written = request.context.writeOutput({ path: target, text: request.file.text });
  return written.outcome === "failed"
    ? createFileStepFailure({
        step: "write",
        path: request.file.path,
        detail: written.error.detail,
      })
    : { outcome: "ok", value: request.file.path };
};

export const writePackageOutput = (request: {
  readonly context: OutputContext;
  readonly files: readonly OutputFile[];
}): Built<BuiltPackage> => {
  const cleared = request.context.clearOutput({ path: request.context.outputRoot });
  if (cleared.outcome === "failed") {
    return createFileStepFailure({
      step: "clear",
      path: request.context.outputRoot,
      detail: cleared.error.detail,
    });
  }
  const written = createBuiltList({
    results: request.files.map((file) => writeOutputFile({ context: request.context, file })),
  });
  return written.outcome === "failed"
    ? written
    : {
        outcome: "ok",
        value: { outputRoot: request.context.outputRoot, files: [...written.value].sort() },
      };
};
