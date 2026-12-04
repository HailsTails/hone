import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../../src/infrastructure/node/process/process-port.ts";
import { createDefaultScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { createPackageBuilder } from "../packing/package-builder.ts";
import { runBuildPackage } from "../packing/package-commands.ts";
import { PUBLIC_TYPE_ENTRIES } from "../type-declarations/package-declarations.ts";
import { createDefaultTypeScriptDeclarationPort } from "../type-declarations/typescript-declaration-port.ts";
import { createEsbuildBundlerPort } from "./esbuild-bundler-port.ts";

const path = createDefaultPathPort({});
const fileText = createDefaultFileTextPort({});
const scratch = createDefaultScratchFilesPort({});
const bundler = createEsbuildBundlerPort({ path });
const declarations = createDefaultTypeScriptDeclarationPort({});

await runBuildPackage({
  process: createDefaultProcessPort({}),
  path,
  build: createPackageBuilder({
    ports: { path, fileText, scratch, bundler, declarations },
    publicEntries: PUBLIC_TYPE_ENTRIES,
  }),
  moduleUrl: import.meta.url,
});
