import type { FileReadResult } from "../../src/application/ports/file-system/file-text-port.ts";

type FileRead = (request: { readonly path: string }) => FileReadResult;

export type InstallProofReadsPort = {
  readonly readPackageManifest: FileRead;
  readonly readInstallSettings: FileRead;
  readonly readInstalledManifest: FileRead;
  readonly readConsumerFile: FileRead;
};
