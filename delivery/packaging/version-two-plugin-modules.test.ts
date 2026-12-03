import { assert, describe, expect, it } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import { isCatalogueName } from "../../src/domain/language-layer/catalogue-name.ts";
import { isAbsolutePath } from "../../src/domain/repository/absolute-path.ts";
import {
  createNamespaceImports,
  createNamespacePluginSpecifier,
  type ProjectionSource,
  type SliceOrigin,
} from "../../src/infrastructure/engines/eslint/runner/config-roots/sliced-projection.ts";
import {
  findVersionOneImports,
  mapVersionOneImportsToVersionTwo,
  VERSION_ONE_PLUGIN_NAMESPACES,
} from "../../src/infrastructure/engines/eslint/runner/projection/version-one-imports.ts";
import { readNamedPiece } from "../../src/infrastructure/engines/named-piece.ts";
import { eslintPieceSettingsSchema } from "../../src/infrastructure/engines/protocol/plugin-settings/eslint-piece-settings-schema.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { packagePlanOf } from "./building/package-plan.ts";
import { PUBLIC_TYPE_ENTRIES } from "./type-declarations/package-declarations.ts";

const PACKAGE = "@hailstails/hone";
const IMPORTED_SPECIFIER = /^import [A-Za-z_$][\w$]* from "([^"]+)";$/gm;

type PieceName = { readonly symptom: string; readonly check: string };

type VersionOneModule = {
  readonly discipline: number;
  readonly namespace: string;
  readonly pieces: readonly PieceName[];
  readonly ruleIds: readonly string[];
};

const VERSION_ONE_MODULES: readonly VersionOneModule[] = [
  {
    discipline: 1,
    namespace: "hone-cd1",
    pieces: [
      { symptom: "untyped-value", check: "explicit-any" },
      { symptom: "untyped-value", check: "implicit-any-let" },
    ],
    ruleIds: ["no-explicit-any", "implicit-any-let"],
  },
  {
    discipline: 2,
    namespace: "hone-cd2",
    pieces: [{ symptom: "claimed-type", check: "non-null-assertions" }],
    ruleIds: ["no-restricted-syntax"],
  },
  {
    discipline: 6,
    namespace: "hone-cd6",
    pieces: [{ symptom: "name-off-its-casing", check: "naming-convention" }],
    ruleIds: ["naming-convention"],
  },
  {
    discipline: 7,
    namespace: "hone-cd7",
    pieces: [{ symptom: "name-off-its-casing", check: "filename-case" }],
    ruleIds: ["filename-case"],
  },
  {
    discipline: 10,
    namespace: "hone-cd10",
    pieces: [{ symptom: "thrown-non-error", check: "throw-only-error" }],
    ruleIds: ["throw-only-error"],
  },
  {
    discipline: 14,
    namespace: "hone",
    pieces: [
      { symptom: "authored-class-or-this", check: "class-keyword" },
      { symptom: "authored-class-or-this", check: "static-members-only" },
    ],
    ruleIds: ["no-class-authoring", "no-extraneous-class"],
  },
  {
    discipline: 27,
    namespace: "hone-cd27",
    pieces: [
      { symptom: "test-switched-off", check: "focused-tests" },
      { symptom: "test-switched-off", check: "skipped-tests" },
    ],
    ruleIds: ["focused-tests", "skipped-tests"],
  },
  {
    discipline: 40,
    namespace: "hone-cd40",
    pieces: [{ symptom: "positional-parameters", check: "parameter-count" }],
    ruleIds: ["max-params"],
  },
  {
    discipline: 41,
    namespace: "hone-cd41",
    pieces: [
      { symptom: "tangled-function", check: "cognitive-complexity" },
      { symptom: "long-function", check: "function-length" },
    ],
    ruleIds: ["cognitive-complexity", "function-length"],
  },
  {
    discipline: 42,
    namespace: "hone-cd42",
    pieces: [{ symptom: "work-inside-a-condition", check: "else-after-an-exit" }],
    ruleIds: ["useless-else"],
  },
  {
    discipline: 44,
    namespace: "hone-cd44",
    pieces: [{ symptom: "rebinding", check: "parameter-reassignment" }],
    ruleIds: ["no-param-reassign"],
  },
];

describe("the imports the version 1 upgrade writes over a packaged install", () => {
  it.each(VERSION_ONE_MODULES)(
    "imports only packaged modules for the $namespace rules and holds every rule the version 1 module exported",
    ({ discipline, namespace, pieces, ruleIds }) => {
      const fileText = createDefaultFileTextPort({});
      const path = createDefaultPathPort({});
      const installRoot = path.join({ segments: [import.meta.dirname, "../.."] });
      const adopterFolder = path.join({ segments: [installRoot, "adopter", "packages", "a"] });
      assert(isAbsolutePath(installRoot) && isAbsolutePath(adopterFolder));
      const piecePaths = VERSION_ONE_MODULES.flatMap((module) =>
        module.pieces.map(
          ({ symptom, check }) =>
            `src/infrastructure/engines/eslint/${symptom}/${check}/piece.json`,
        ),
      );
      const sourcePieces = piecePaths.map((piecePath) => {
        const read = fileText.read({ path: path.join({ segments: [installRoot, piecePath] }) });
        assert(read.outcome === "ok");
        return { path: piecePath, text: read.value };
      });
      const plan = packagePlanOf({ sourcePaths: piecePaths, pieces: sourcePieces });
      assert(plan.outcome === "ok");
      const builtPieces = new Map(
        plan.value.pieces.map((piece) => [
          path.join({ segments: [installRoot, piece.path] }),
          piece.text,
        ]),
      );
      const installedText: Pick<FileTextPort, "exists" | "read"> = {
        exists: fileText.exists,
        read: (request) => {
          const built = builtPieces.get(request.path);
          return built === undefined ? fileText.read(request) : { outcome: "ok", value: built };
        },
      };
      const clauses = pieces.map(({ symptom, check }) => {
        assert(isCatalogueName(symptom) && isCatalogueName(check));
        const piece = readNamedPiece({
          fileText: installedText,
          path,
          installRoot,
          ruleSetRoot: installRoot,
          mechanism: "eslint",
          symptom,
          check,
        });
        assert(piece.outcome === "ok");
        const settings = eslintPieceSettingsSchema.parse(piece.value.settings);
        const source: ProjectionSource =
          settings.reuses === undefined
            ? {
                kind: "module",
                pieceRoot: piece.value.pieceRoot,
                pluginModule: settings.pluginModule,
              }
            : { kind: "reused", reuses: settings.reuses };
        return { pluginNamespace: settings.pluginNamespace, rule: settings.rule, source };
      });
      const versionOneSpecifier = `${PACKAGE}/mechanisms/eslint/CD-${discipline}/cd${discipline}/cd${discipline}.eslint-plugin.js`;
      const text = `import piece0 from "${versionOneSpecifier}";\nexport default [];\n`;

      const origin: SliceOrigin = {
        path,
        repoRoot: adopterFolder,
        installRoot,
        install: { form: "package", root: installRoot, name: PACKAGE },
      };
      const namespaces = createNamespaceImports({
        clauses,
        importingDirectory: adopterFolder,
        origin,
      });
      assert(namespaces.outcome === "ok");
      const namespacePluginSpecifier = createNamespacePluginSpecifier({
        importingDirectory: adopterFolder,
        origin,
      });
      assert(namespacePluginSpecifier.outcome === "ok");
      const mapped = mapVersionOneImportsToVersionTwo({
        text,
        imports: findVersionOneImports({ text }),
        namespaces: namespaces.value,
        namespacePluginSpecifier: namespacePluginSpecifier.value,
      });

      const exported = new Set([
        ...plan.value.exported.map((entry) =>
          typeof entry === "string" ? `${PACKAGE}/${entry}` : `${PACKAGE}/${entry.specifier}`,
        ),
        ...PUBLIC_TYPE_ENTRIES.map((entry) => `${PACKAGE}/${entry.subpath}`),
      ]);
      assert(mapped.outcome === "ok");
      const imported = [...mapped.value.matchAll(IMPORTED_SPECIFIER)].map(
        ([, specifier]) => specifier,
      );
      const rules = namespaces.value
        .filter((entry) => entry.namespace === namespace)
        .flatMap((entry) => entry.rules.map(({ rule }) => rule));
      expect(VERSION_ONE_PLUGIN_NAMESPACES.get(versionOneSpecifier)).toBe(namespace);
      expect(imported.length).toBeGreaterThan(0);
      expect(imported.filter((specifier) => !exported.has(specifier ?? ""))).toEqual([]);
      expect(rules).toEqual(expect.arrayContaining([...ruleIds]));
    },
  );
});
