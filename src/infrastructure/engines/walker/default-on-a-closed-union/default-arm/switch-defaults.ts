import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { type CodeLine, createCodeLines } from "../../runner/pieces/code-text.ts";
import {
  mapFileToFolderScope,
  typeScriptSourceEligibility,
} from "../../runner/pieces/source-scope.ts";
import { compactSourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import { TS_OR_TSX_EXTENSION } from "../../runner/pieces/ts-or-tsx-file.ts";
import type { PieceHit, PreparedFileCheck, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const SYNTAX_EDITION: WrittenEdition = "2";

const SWITCH_OPEN = /\bswitch\s*\(/g;
const CLOSING_BRACE = /\}/g;
const DEFAULT_ARM = /(^|[^.\w])default\s*:/;

type SwitchState = {
  readonly depth: number;
  readonly hits: readonly PieceHit[];
};

type BindingsByReading = {
  readonly lines: readonly CheckBinding[];
  readonly syntax: readonly CheckBinding[];
};

const mapFileToJudgingBindings = (request: {
  readonly file: string;
  readonly bindings: readonly CheckBinding[];
}): BindingsByReading => {
  const { lines = [], syntax = [] } = Object.groupBy(request.bindings, ({ edition }) =>
    mapEditionToReach({ edition, introducedIn: SYNTAX_EDITION }) === "reached" ? "syntax" : "lines",
  );
  return {
    lines:
      TS_OR_TSX_EXTENSION.test(request.file) && mapFileToFolderScope(request) === "authored"
        ? lines
        : [],
    syntax: typeScriptSourceEligibility(request) === "eligible" ? syntax : [],
  };
};

const mapLinesToHits = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly codeLines: readonly CodeLine[];
}): readonly PieceHit[] =>
  [...request.codeLines.entries()].reduce<SwitchState>(
    (state, [index, line]) => {
      const opens = (line.code.match(SWITCH_OPEN) ?? []).length;
      const closes = (line.code.match(CLOSING_BRACE) ?? []).length;
      const snippet = compactSourceSnippetOf(line.source.trim());
      const hits =
        state.depth + opens > 0 && DEFAULT_ARM.test(line.code)
          ? request.bindings.map((binding) => ({
              check: binding.address,
              anchor: { line: index + 1, column: 0 },
              snippet,
            }))
          : [];
      return {
        depth: Math.max(0, state.depth + opens - closes),
        hits: [...state.hits, ...hits],
      };
    },
    { depth: 0, hits: [] },
  ).hits;

const readLineText = (request: {
  readonly tree: SyntaxTree;
  readonly position: number;
}): string => {
  const { text } = request.tree;
  const start = text.lastIndexOf("\n", request.position - 1) + 1;
  const end = text.indexOf("\n", request.position);
  return text.slice(start, end === -1 ? text.length : end);
};

const createSyntaxCheck = (request: {
  readonly judging: BindingsByReading;
  readonly syntaxApi: SyntaxApi;
}): PreparedFileCheck => {
  const { judging, syntaxApi } = request;
  return {
    kind: "syntax",
    createObservers: ({ sourceFile, createAnchor }) => {
      const hits: PieceHit[] = [];
      return {
        readNode: ({ node }) => {
          if (!syntaxApi.isDefaultClause(node)) return;
          const position = node.getStart(sourceFile);
          const snippet = compactSourceSnippetOf(
            readLineText({ tree: sourceFile, position }).trim(),
          );
          hits.push(
            ...judging.syntax.map(({ address }) => ({
              check: address,
              anchor: createAnchor({ position }),
              snippet,
            })),
          );
        },
        readHits: () =>
          judging.lines.length === 0
            ? hits
            : [
                ...hits,
                ...mapLinesToHits({
                  bindings: judging.lines,
                  codeLines: createCodeLines({ sourceFile, syntaxApi }),
                }),
              ],
      };
    },
  };
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        const judging = mapFileToJudgingBindings({ file, bindings });
        if (judging.syntax.length > 0)
          return { outcome: "ok", value: createSyntaxCheck({ judging, syntaxApi }) };
        if (judging.lines.length === 0) return { outcome: "ok", value: { kind: "skipped" } };
        return {
          outcome: "ok",
          value: {
            kind: "code-lines",
            mapCodeLinesToHits: ({ codeLines }) =>
              mapLinesToHits({ bindings: judging.lines, codeLines }),
          },
        };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
