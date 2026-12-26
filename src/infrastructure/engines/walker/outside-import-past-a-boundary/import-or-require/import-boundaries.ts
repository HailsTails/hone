import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapSpecifierToPackageListing } from "../../../../../domain/runner/package-listing.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { WrittenImport } from "../../../../../domain/runner/written-import-types.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import { readCheckSetting } from "../../runner/pieces/check-setting.ts";
import { mapFileToScriptEligibility } from "../../runner/pieces/source-scope.ts";
import { TS_OR_TSX_EXTENSION } from "../../runner/pieces/ts-or-tsx-file.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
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

const createConfinedImportHit = (request: {
  readonly confined: ConfinedCheck;
  readonly anchor: PieceHit["anchor"];
  readonly specifier: string;
}): PieceHit => ({
  check: request.confined.binding.address,
  anchor: request.anchor,
  snippet: `banned third-party import: ${request.specifier} — use its recorded wrapping boundary`,
  specifics: { "outside-party": request.specifier },
});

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

const createNodeSchemeHits = (request: {
  readonly confined: readonly ConfinedCheck[];
  readonly anchor: PieceHit["anchor"];
  readonly specifier: string;
}): readonly PieceHit[] => {
  const snippet = `bare node: stdlib import - confined; only a wrapping file this repository records as an authorised location may import it: ${request.specifier}`;
  return request.confined.map(({ binding }) => ({
    check: binding.address,
    anchor: request.anchor,
    snippet,
    specifics: { "outside-party": request.specifier },
  }));
};

const readConfinedChecks = (request: {
  readonly bindings: readonly CheckBinding[];
}): Result<readonly ConfinedCheck[], PieceFailure> =>
  gatheredOutcomes({
    outcomes: request.bindings.map((binding): Result<readonly ConfinedCheck[], PieceFailure> => {
      const packageNames = readCheckSetting({
        binding,
        name: "confinedOutsideDependencies",
        kind: "text-list",
      });
      if (packageNames.outcome === "failed") return packageNames;
      return {
        outcome: "ok",
        value: [createConfinedCheck({ binding, packageNames: packageNames.value })],
      };
    }),
  });

const mapImportToHits = (request: {
  readonly confined: readonly ConfinedCheck[];
  readonly tree: SyntaxTree;
  readonly written: WrittenImport;
  readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
}): readonly PieceHit[] => {
  const { confined, written } = request;
  if (written.form === "module-mock" || written.specifier.site === "computed") return [];
  const specifier = written.specifier.text;
  const reading = mapImportToReading(request);
  const confining = confined.filter(
    (check) => mapSpecifierToConfinement({ confined: check, reading, specifier }) === "confined",
  );
  const stdlib = specifier.startsWith(NODE_SCHEME);
  if (confining.length === 0 && !stdlib) return [];
  const anchor = request.createAnchor({ position: written.position });
  return [
    ...confining.map((check) => createConfinedImportHit({ confined: check, anchor, specifier })),
    ...(stdlib ? createNodeSchemeHits({ confined, anchor, specifier }) : []),
  ];
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const settled = readConfinedChecks({ bindings });
    if (settled.outcome === "failed") return settled;
    const confined = settled.value;
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const judging = mapFileToJudgingChecks({ file, confined });
          if (judging.length === 0) return { outcome: "ok", value: { kind: "skipped" } };
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) => {
                const hits: PieceHit[] = [];
                return {
                  readNode: ({ node }) => {
                    hits.push(
                      ...mapNodeToWrittenImports({ syntaxApi, tree: sourceFile, node }).flatMap(
                        (written) =>
                          mapImportToHits({
                            confined: judging,
                            tree: sourceFile,
                            written,
                            createAnchor,
                          }),
                      ),
                    );
                  },
                  readHits: () => hits,
                };
              },
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
