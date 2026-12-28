import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapSpecifierToPackageListing } from "../../../../../domain/runner/package-listing.ts";
import type { WrittenImport } from "../../../../../domain/runner/written-import-types.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import {
  createModuleOriginReader,
  type ReadModuleOriginInRepository,
} from "../../runner/own-modules.ts";
import { mapFileToScriptEligibility } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";

const VOCABULARY_PACKAGES = ["neverthrow", "ts-pattern", "fp-ts", "type-fest", "lodash"] as const;

const mapImportToHits = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly file: RepoPath;
  readonly written: WrittenImport;
  readonly readModuleOrigin: ReadModuleOriginInRepository;
  readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
}): readonly PieceHit[] => {
  const { bindings, file, written, readModuleOrigin, createAnchor } = request;
  if (written.specifier.site === "computed") return [];
  const specifier = written.specifier.text;
  if (
    mapSpecifierToPackageListing({ specifier, packageNames: VOCABULARY_PACKAGES }) === "unlisted" ||
    readModuleOrigin({ file, specifier }) === "own"
  ) {
    return [];
  }
  const anchor = createAnchor({ position: written.position });
  return bindings.map(({ address }) => ({
    check: address,
    anchor,
    snippet: `imports an outside vocabulary for basic logic: ${specifier}`,
  }));
};

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({ bindings, repository, syntaxApi }) => {
    const readModuleOrigin = createModuleOriginReader({ repository, syntaxApi });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          if (mapFileToScriptEligibility({ file }) === "skipped") {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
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
                            bindings,
                            file,
                            written,
                            readModuleOrigin,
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
