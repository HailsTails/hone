import { compareCodeUnits } from "../../../../../domain/code-unit-order.ts";
import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { sourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import {
  createRepeatedPatternHits,
  type FilePatterns,
  type WrittenPattern,
} from "./other-writers.ts";

const createPatternKey = (written: string): string => {
  const flagsStart = written.lastIndexOf("/");
  const flags = [...written.slice(flagsStart + 1)]
    .toSorted((left, right) => compareCodeUnits({ left, right }))
    .join("");
  return `${written.slice(0, flagsStart + 1)}${flags}`;
};

const mapNodeToPatternText = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): string | undefined =>
  request.syntaxApi.isRegularExpressionLiteral(request.node) ? request.node.text : undefined;

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const filesPatterns: FilePatterns[] = [];
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) =>
          typeScriptSourceEligibility({ file }) === "skipped"
            ? { outcome: "ok", value: { kind: "skipped" } }
            : {
                outcome: "ok",
                value: {
                  kind: "syntax",
                  createObservers: ({ sourceFile, createAnchor }) => {
                    const patterns: WrittenPattern[] = [];
                    return {
                      readNode: ({ node }) => {
                        const written = mapNodeToPatternText({ syntaxApi, node });
                        if (written === undefined) return;
                        patterns.push({
                          key: createPatternKey(written),
                          written,
                          hit: {
                            anchor: createAnchor({ position: node.getStart(sourceFile) }),
                            snippet: sourceSnippetOf(written),
                          },
                        });
                      },
                      readHits: () => {
                        filesPatterns.push({ file, patterns });
                        return [];
                      },
                    };
                  },
                },
              },
        readHits: () => ({
          outcome: "ok",
          value: createRepeatedPatternHits({
            addresses: bindings.map(({ address }) => address),
            filesPatterns,
          }),
        }),
      },
    };
  },
};
