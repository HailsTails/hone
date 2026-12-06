import { defaultTypeScriptModules } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
import { createParsePort } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { runBoundResultRecipe } from "./bound-result-run.ts";

const typescript = await defaultTypeScriptModules.typescript();

runBoundResultRecipe({
  process: createDefaultProcessPort({}),
  files: createDefaultFileTextPort({}),
  parsePort: createParsePort({ syntaxApi: typescript.default }),
});
