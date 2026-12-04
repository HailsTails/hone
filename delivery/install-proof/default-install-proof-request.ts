import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { createEsbuildBundlerPort } from "../packaging/building/esbuild-bundler-port.ts";
import { createPackageBuilder } from "../packaging/packing/package-builder.ts";
import { createPackagePacker } from "../packaging/packing/package-packer.ts";
import { createTarballPacker } from "../packaging/packing/tarball-packer.ts";
import { PUBLIC_TYPE_ENTRIES } from "../packaging/type-declarations/package-declarations.ts";
import { createDefaultTypeScriptDeclarationPort } from "../packaging/type-declarations/typescript-declaration-port.ts";
import { PROOF_CASES } from "./install-proof-plan.ts";
import {
  createDefaultCommandRunPort,
  createDefaultScratchFilesPort,
} from "./install-proof-ports.ts";
import type { InstallProofRequest } from "./run-install-proof.ts";

export const defaultInstallProofRequestOf = (request: {
  readonly moduleUrl: string;
}): InstallProofRequest => {
  const fileText = createDefaultFileTextPort({});
  const path = createDefaultPathPort({});
  const scratch = createDefaultScratchFilesPort({});
  const commands = createDefaultCommandRunPort({});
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
        build: createPackageBuilder({
          ports: { path, fileText, scratch, bundler, declarations },
          publicEntries: PUBLIC_TYPE_ENTRIES,
        }),
      }),
    }),
    moduleUrl: request.moduleUrl,
    proofCases: PROOF_CASES,
  };
};
