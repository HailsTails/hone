import { dependencyOf } from "../../../../../domain/records/hone-records/outside-dependency.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { WrittenImport } from "../../../../../domain/runner/written-import-types.ts";
import { mapFileToLayer } from "../../../../../domain/settings/layers.ts";
import { createDeclaredTargets } from "../../runner/declared-import-reach.ts";
import {
  mapNodeToImportedNames,
  mapNodeToWrittenImports,
} from "../../runner/import-specifier-sites.ts";
import { mapImportToTarget, type LayerReading } from "../../runner/layered-imports.ts";
import {
  type ConfinedModule,
  mapOutsideImportToBindings,
  createPreparedConfinement,
  mapSpecifierToConfinement,
  readConfiguredParties,
  type ReportConfinedUse,
} from "../../runner/pieces/confinement.ts";
import { mapSpecifierToBareNodeName } from "../../runner/pieces/node-built-in-import.ts";
import {
  mapFileToScriptEligibility,
  testFileEligibility,
} from "../../runner/pieces/source-scope.ts";
import { TS_OR_TSX_EXTENSION } from "../../runner/pieces/ts-or-tsx-file.ts";
import type { WalkerPiece, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxTree, SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import {
  createSchemaReader,
  SCHEMA_CHECK,
} from "../../schema-past-its-adapter/schema-use/schema-use.ts";

type FileReading = "ts-and-tsx" | "every-script";

type ConfinedCheck = ConfinedModule & { readonly files: FileReading };

const EVERY_FORM_EDITION: WrittenEdition = "2";

const EVERY_SCRIPT_EDITION: WrittenEdition = "3";

const createConfinedCheck = (request: {
  readonly binding: CheckBinding;
  readonly packageNames: readonly string[];
}): ConfinedCheck => ({
  binding: request.binding,
  packageNames: request.packageNames,
  reading:
    mapEditionToReach({
      edition: request.binding.edition,
      introducedIn: EVERY_FORM_EDITION,
    }) === "reached"
      ? "every-form"
      : "from-on-its-line",
  files:
    mapEditionToReach({
      edition: request.binding.edition,
      introducedIn: EVERY_SCRIPT_EDITION,
    }) === "reached"
      ? "every-script"
      : "ts-and-tsx",
});

const mapFileToJudgingChecks = (request: {
  readonly file: string;
  readonly confined: readonly ConfinedCheck[];
}): readonly ConfinedCheck[] => {
  if (mapFileToScriptEligibility({ file: request.file }) === "skipped") return [];
  return TS_OR_TSX_EXTENSION.test(request.file)
    ? request.confined
    : request.confined.filter(({ files }) => files === "every-script");
};

const mapImportToReading = (request: {
  readonly tree: SyntaxTree;
  readonly written: WrittenImport;
}): ConfinedModule["reading"] => {
  const { form, position } = request.written;
  if (form !== "import-from" && form !== "export-from") return "every-form";
  const lineStart = request.tree.text.lastIndexOf("\n", position) + 1;
  return request.tree.text.slice(lineStart, position).trim() === ""
    ? "every-form"
    : "from-on-its-line";
};

const reportImport = (request: {
  readonly confined: readonly ConfinedCheck[];
  readonly tree: SyntaxTree;
  readonly written: WrittenImport;
  readonly report: ReportConfinedUse;
}): "reported" | "unreported" => {
  const { confined, written } = request;
  if (written.form === "module-mock" || written.specifier.site === "computed") return "unreported";
  const specifier = written.specifier.text;
  const { packages, stdlib } = mapSpecifierToConfinement({
    parties: confined,
    reading: mapImportToReading(request),
    specifier,
  });
  const specifics = { "outside-party": specifier };
  if (packages.length > 0)
    request.report({
      bindings: packages,
      position: written.position,
      evidence: {
        snippet: `banned third-party import: ${specifier} — use its recorded wrapping boundary`,
        specifics,
      },
    });
  if (stdlib.length > 0)
    request.report({
      bindings: stdlib,
      position: written.position,
      evidence: {
        snippet: `bare node: stdlib import - confined; only a wrapping file this repository records as an authorised location may import it: ${specifier}`,
        specifics,
      },
    });
  return packages.length + stdlib.length > 0 ? "reported" : "unreported";
};

const HARNESS_NAMES: ReadonlySet<string> = new Set(["it", "test", "describe", "expect", "assert"]);

const readHarnesses = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly sourceFile: SyntaxTree;
}): ReadonlySet<string> => {
  const { syntaxApi, sourceFile } = request;
  return new Set(
    sourceFile.statements.flatMap((node) => {
      if (
        !syntaxApi.isImportDeclaration(node) ||
        !syntaxApi.isStringLiteralLike(node.moduleSpecifier)
      )
        return [];
      const names = mapNodeToImportedNames({ syntaxApi, node, form: "value", naming: "imported" });
      return names.some((name) => HARNESS_NAMES.has(name)) ? [node.moduleSpecifier.text] : [];
    }),
  );
};

const createOutsideReader = (
  request: LayerReading & {
    readonly repository: WalkerRepository;
    readonly file: RepoPath;
    readonly sourceFile: SyntaxTree;
    readonly syntaxApi: SyntaxApi;
    readonly report: ReportConfinedUse;
    readonly parties: readonly ConfinedCheck[];
  },
) => {
  const { file, sourceFile, syntaxApi, repository, parties, report } = request;
  const layer = mapFileToLayer(request);
  const harnesses =
    testFileEligibility({ file, testFiles: repository.testFiles }) === "eligible"
      ? readHarnesses({ syntaxApi, sourceFile })
      : new Set<string>();
  const imports = parties.filter(({ binding }) => binding.address !== SCHEMA_CHECK);
  const schema = createSchemaReader({ parties, role: layer?.role, syntaxApi, sourceFile, report });
  const readImport = (written: WrittenImport, earlier: "reported" | "unreported") => {
    if (written.form === "module-mock" || written.specifier.site === "computed") return;
    const specifier = written.specifier.text;
    if (harnesses.has(specifier)) return;
    const target = mapImportToTarget({
      ...request,
      specifier,
      form: written.form,
      reach: "declared",
    });
    if (target !== undefined && request.files.has(target.target)) return;
    const party = dependencyOf({ specifier: mapSpecifierToBareNodeName(specifier) });
    const bindings = mapOutsideImportToBindings({ parties: imports, party, role: layer?.role });
    if (bindings.length === 0 && earlier === "unreported") {
      schema.readImport({ party, specifier, position: written.position });
      return;
    }
    if (bindings.length === 0) return;
    report({
      bindings,
      position: written.position,
      evidence: {
        snippet: `outside import: ${specifier} — use its adapter`,
        specifics: { "outside-party": { dependency: party } },
      },
    });
  };
  return { readInference: schema.readInference, readImport };
};

const readParties = (bindings: readonly CheckBinding[]) => {
  const configured = readConfiguredParties({
    bindings: bindings.filter((binding) => binding.address !== SCHEMA_CHECK),
    setting: "confinedOutsideDependencies",
  });
  if (configured.outcome === "failed") return configured;
  const schema = readConfiguredParties({
    bindings: bindings.filter((binding) => binding.address === SCHEMA_CHECK),
    setting: "schemaLibraries",
  });
  if (schema.outcome === "failed") return schema;
  return { outcome: "ok", value: [...configured.value, ...schema.value] } as const;
};

export const check: WalkerPiece = {
  createPreparedCheck: ({
    bindings,
    syntaxApi,
    repository,
    layers = [],
    generated = [],
    uncheckedFiles = [],
  }) => {
    const configured = readParties(bindings);
    if (configured.outcome === "failed") return configured;
    const declaredTargets = createDeclaredTargets({ repository, syntaxApi, uncheckedFiles });
    const files: ReadonlySet<string> = new Set([...repository.files, ...uncheckedFiles]);
    const confined = configured.value.map(({ binding, names }) =>
      createConfinedCheck({ binding, packageNames: names }),
    );
    return {
      outcome: "ok",
      value: createPreparedConfinement({
        kind: "syntax",
        mapFileToParties: (file) => mapFileToJudgingChecks({ file, confined }),
        createReader: ({ active, sourceFile, report, file }) => {
          const byEdition = Object.groupBy(active, ({ binding }) =>
            mapEditionToReach({ edition: binding.edition, introducedIn: "4" }),
          );
          const outside =
            byEdition.reached === undefined
              ? undefined
              : createOutsideReader({
                  file,
                  sourceFile,
                  report,
                  syntaxApi,
                  parties: byEdition.reached,
                  layers,
                  generated,
                  declaredTargets,
                  files,
                  repository,
                });
          return ({ node }) => {
            outside?.readInference(node);
            mapNodeToWrittenImports({ syntaxApi, tree: sourceFile, node }).forEach((written) => {
              const earlier =
                byEdition["not-reached"] === undefined
                  ? "unreported"
                  : reportImport({
                      confined: byEdition["not-reached"],
                      tree: sourceFile,
                      written,
                      report,
                    });
              outside?.readImport(written, earlier);
            });
          };
        },
      }),
    };
  },
};
