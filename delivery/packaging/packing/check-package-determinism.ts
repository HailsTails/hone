import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../../src/infrastructure/node/process/process-port.ts";
import {
  createDefaultCommandRunPort,
  createDefaultScratchFilesPort,
} from "../../install-proof/install-proof-ports.ts";
import { createEsbuildBundlerPort } from "../building/esbuild-bundler-port.ts";
import { PUBLIC_TYPE_ENTRIES } from "../type-declarations/package-declarations.ts";
import { createDefaultTypeScriptDeclarationPort } from "../type-declarations/typescript-declaration-port.ts";
import { createPackageBuilder } from "./package-builder.ts";
import { runPackageDeterminism } from "./package-commands.ts";
import { createPackagePacker } from "./package-packer.ts";
import { createPackedBuildsComparison } from "./packed-builds-comparison.ts";

const path = createDefaultPathPort({});
const fileText = createDefaultFileTextPort({});
const scratch = createDefaultScratchFilesPort({});
const bundler = createEsbuildBundlerPort({ path });
const declarations = createDefaultTypeScriptDeclarationPort({});

await runPackageDeterminism({
  process: createDefaultProcessPort({}),
  path,
  scratch,
  packer: createPackagePacker({
    path,
    scratch,
    commands: createDefaultCommandRunPort({}),
    build: createPackageBuilder({
      ports: { path, fileText, scratch, bundler, declarations },
      publicEntries: PUBLIC_TYPE_ENTRIES,
    }),
  }),
  compare: createPackedBuildsComparison({ path, fileText, scratch }),
  moduleUrl: import.meta.url,
});
