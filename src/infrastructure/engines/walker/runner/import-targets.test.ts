import { assert, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { createResolvedFileReader } from "./import-targets.ts";
import { textsDisk } from "./pieces/walker-disk.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

it("resolves an alias under the importing file's governing tsconfig", () => {
  const files = everyOk({
    entries: ["tsconfig.json", "src/domain/order.ts", "src/infrastructure/orders-file.ts"] as const,
    resolve: createRepoPath,
  });
  assert(files.outcome === "ok");
  const [, order, ordersFile] = files.value;
  const readResolvedFile = createResolvedFileReader({
    repository: {
      files: files.value,
      readPresence: () => "present",
      disk: textsDisk({
        root: "/repo",
        texts: {
          "tsconfig.json":
            '{ "compilerOptions": { "module": "nodenext", "allowImportingTsExtensions": true, "paths": { "#infrastructure/*": ["./src/infrastructure/*"] } } }',
          "src/domain/order.ts": "export const order = 1;\n",
          "src/infrastructure/orders-file.ts": "export const readOrders = 1;\n",
        },
      }),
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi: SYNTAX_API,
  });

  const resolved = readResolvedFile({ file: order, specifier: "#infrastructure/orders-file.ts" });

  expect(resolved).toBe(ordersFile);
});

it("leaves an alias unresolved where no tsconfig governs the importing file", () => {
  const files = everyOk({
    entries: ["src/domain/order.ts", "src/infrastructure/orders-file.ts"] as const,
    resolve: createRepoPath,
  });
  assert(files.outcome === "ok");
  const [order] = files.value;
  const readResolvedFile = createResolvedFileReader({
    repository: {
      files: files.value,
      readPresence: () => "present",
      disk: textsDisk({
        root: "/repo",
        texts: {
          "src/domain/order.ts": "export const order = 1;\n",
          "src/infrastructure/orders-file.ts": "export const readOrders = 1;\n",
        },
      }),
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi: SYNTAX_API,
  });

  const resolved = readResolvedFile({ file: order, specifier: "#infrastructure/orders-file.ts" });

  expect(resolved).toBeUndefined();
});
