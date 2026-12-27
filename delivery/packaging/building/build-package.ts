import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../../src/infrastructure/node/process/process-port.ts";
import { createDefaultScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { runBuildPackage } from "../packing/package-commands.ts";
import { createDefaultPackageBuilder } from "./default-package-builder.ts";

const path = createDefaultPathPort({});
const fileText = createDefaultFileTextPort({});
const scratch = createDefaultScratchFilesPort();

await runBuildPackage({
  process: createDefaultProcessPort({}),
  path,
  build: createDefaultPackageBuilder({ path, fileText, scratch }),
  moduleUrl: import.meta.url,
});
