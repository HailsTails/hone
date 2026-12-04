import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { createEsbuildBundlerPort } from "../packaging/building/esbuild-bundler-port.ts";
import { buildPackage } from "../packaging/building/package-build.ts";
import { createPackagePacker } from "../packaging/packing/package-packer.ts";
import { createTarballPacker } from "../packaging/packing/tarball-packer.ts";
import { createDefaultTypeScriptDeclarationPort } from "../packaging/type-declarations/typescript-declaration-port.ts";
import { createDefaultCommandRunPort } from "./command-run-port.ts";
import { PROOF_CASES } from "./install-proof-plan.ts";
import { createDefaultScratchFilesPort } from "./install-proof-ports.ts";
import type { InstallProofRequest } from "./run-install-proof.ts";

export const defaultInstallProofRequestOf = (request: {
  readonly moduleUrl: string;
}): InstallProofRequest => {
  const path = createDefaultPathPort({});
  const fileText = createDefaultFileTextPort({});
  const path = createDefaultPathPort({});
  const scratch = createDefaultScratchFilesPort();
  const commands = createDefaultCommandRunPort();
  const bundler = createEsbuildBundlerPort({ path });
  const declarations = createDefaultTypeScriptDeclarationPort({});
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
        build: {
          run: ({ packageRoot, outputRoot }) =>
            buildPackage({
              ports: { path, fileText, scratch, bundler, declarations },
              packageRoot,
              outputRoot,
            }),
        },
      }),
    }),
    moduleUrl: request.moduleUrl,
    proofCases: PROOF_CASES,
  };
};
