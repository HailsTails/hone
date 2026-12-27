import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapSpecifierToPackageListing } from "../../../../../domain/runner/package-listing.ts";
import type { WrittenImport } from "../../../../../domain/runner/written-import-types.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import {
  createPreparedConfinement,
  readConfiguredParties,
  type ReportConfinedUse,
} from "../../runner/pieces/confinement.ts";
import { mapFileToScriptEligibility } from "../../runner/pieces/source-scope.ts";
import { TS_OR_TSX_EXTENSION } from "../../runner/pieces/ts-or-tsx-file.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

type SpecifierReading = "from-on-its-line" | "every-form";

type FileReading = "ts-and-tsx" | "every-script";

type ConfinedCheck = {
  readonly binding: CheckBinding;
  readonly packageNames: readonly string[];
  readonly reading: SpecifierReading;
  readonly files: FileReading;
};

const EVERY_FORM_EDITION: WrittenEdition = "2";

const EVERY_SCRIPT_EDITION: WrittenEdition = "3";

const NODE_SCHEME = "node:";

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
}): SpecifierReading => {
  const { form, position } = request.written;
  if (form !== "import-from" && form !== "export-from") return "every-form";
  const lineStart = request.tree.text.lastIndexOf("\n", position) + 1;
  return request.tree.text.slice(lineStart, position).trim() === ""
    ? "every-form"
    : "from-on-its-line";
};

const mapSpecifierToConfinement = (request: {
  readonly confined: ConfinedCheck;
  readonly reading: SpecifierReading;
  readonly specifier: string;
}): "confined" | "free" =>
  (request.confined.reading === "every-form" || request.reading === "from-on-its-line") &&
  mapSpecifierToPackageListing({
    specifier: request.specifier,
    packageNames: request.confined.packageNames,
  }) === "listed"
    ? "confined"
    : "free";

const reportImport = (request: {
  readonly confined: readonly ConfinedCheck[];
  readonly tree: SyntaxTree;
  readonly written: WrittenImport;
  readonly report: ReportConfinedUse;
}): void => {
  const { confined, written } = request;
  if (written.form === "module-mock" || written.specifier.site === "computed") return;
  const specifier = written.specifier.text;
  const reading = mapImportToReading(request);
  const confining = confined.filter(
    (check) => mapSpecifierToConfinement({ confined: check, reading, specifier }) === "confined",
  );
  const specifics = { "outside-party": specifier };
  if (confining.length > 0)
    request.report({
      bindings: confining.map(({ binding }) => binding),
      position: written.position,
      evidence: {
        snippet: `banned third-party import: ${specifier} — use its recorded wrapping boundary`,
        specifics,
      },
    });
  if (specifier.startsWith(NODE_SCHEME))
    request.report({
      bindings: confined.map(({ binding }) => binding),
      position: written.position,
      evidence: {
        snippet: `bare node: stdlib import - confined; only a wrapping file this repository records as an authorised location may import it: ${specifier}`,
        specifics,
      },
    });
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const configured = readConfiguredParties({ bindings, setting: "confinedOutsideDependencies" });
    if (configured.outcome === "failed") return configured;
    const confined = configured.value.map(({ binding, names }) =>
      createConfinedCheck({ binding, packageNames: names }),
    );
    return {
      outcome: "ok",
      value: createPreparedConfinement({
        mapFileToParties: (file) => mapFileToJudgingChecks({ file, confined }),
        createReader:
          ({ active, sourceFile, report }) =>
          ({ node }) => {
            mapNodeToWrittenImports({ syntaxApi, tree: sourceFile, node }).forEach((written) =>
              reportImport({ confined: active, tree: sourceFile, written, report }),
            );
          },
      }),
    };
  },
};
