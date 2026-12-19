import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../../src/infrastructure/node/process/process-port.ts";
import { createDefaultScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { createPackageContentPorts } from "./package-build.ts";
import { checkShippedPageVersions } from "./published-package.ts";

const process = createDefaultProcessPort({});
const checked = checkShippedPageVersions({
  packageRoot: ".",
  ports: createPackageContentPorts({
    path: createDefaultPathPort({}),
    fileText: createDefaultFileTextPort({}),
    scratch: createDefaultScratchFilesPort(),
  }),
});

if (checked.outcome === "failed") {
  process.writeOut({ text: checked.error + "\n" });
  process.exitWith({ code: 1 });
}
