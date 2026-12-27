import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { createDefaultPackageBuilder } from "../packaging/building/default-package-builder.ts";
import { createPackagePacker } from "../packaging/packing/package-packer.ts";
import { createTarballPacker } from "../packaging/packing/tarball-packer.ts";
import { createDefaultCommandRunPort } from "./command-run-port.ts";
import { PROOF_CASES } from "./install-proof-plan.ts";
import { createDefaultScratchFilesPort } from "./install-proof-ports.ts";
import type { InstallProofRequest } from "./run-install-proof.ts";

export const createDefaultInstallProofRequest = (request: {
  readonly moduleUrl: string;
}): InstallProofRequest => {
  const path = createDefaultPathPort({});
  const fileText = createDefaultFileTextPort({});
  const scratch = createDefaultScratchFilesPort();
  const commands = createDefaultCommandRunPort();
  return {
    process: createDefaultProcessPort({}),
    path,
    fileText,
    reads: {
      readPackageManifest: fileText.read,
      readInstallSettings: fileText.read,
      readInstalledManifest: fileText.read,
      readConsumerFile: fileText.read,
    },
    scratch,
    commands,
    packer: createTarballPacker({
      path,
      packer: createPackagePacker({
        path,
        scratch,
        commands,
        build: createDefaultPackageBuilder({ path, fileText, scratch }),
      }),
    }),
    moduleUrl: request.moduleUrl,
    proofCases: PROOF_CASES,
  };
};
