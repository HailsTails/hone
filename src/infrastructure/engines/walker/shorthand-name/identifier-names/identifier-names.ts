import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import { sourceSnippetAt } from "../../runner/pieces/source-snippet.ts";
import type {
  PieceHit,
  PreparedFileCheck,
  SourceObservers,
  WalkerPiece,
} from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const mapFileToSourceEligibility = (request: {
  readonly file: string;
}): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (mapFileToFolderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const BANNED_SHORTHAND_NAMES: readonly string[] = [
  "c",
  "op",
  "s",
  "cb",
  "fn",
  "tx",
  "e",
  "ev",
  "acc",
  "item",
  "k",
  "v",
  "el",
  "arr",
  "i",
  "j",
  "n",
  "obj",
  "val",
  "res",
  "req",
  "tmp",
  "temp",
];
const BANNED_FILLER_NAMES: readonly string[] = [
  "object",
  "obj",
  "args",
  "arguments",
  "details",
  "extra",
  "extras",
  "data",
  "info",
  "params",
  "parameters",
  "props",
  "payload",
  "body",
  "value",
  "result",
  "stuff",
  "things",
  "misc",
  "metadata",
];

type DeclarationHit = {
  readonly owner: number;
  readonly hit: PieceHit;
};

type DeclaredName =
  | { readonly role: "scope-owner" | "function" | "binding-element"; readonly name?: SyntaxNode }
  | { readonly role: "unnamed" };

type NameSource = {
  readonly bindings: readonly CheckBinding[];
  readonly syntaxApi: SyntaxApi;
  readonly sourceFile: SyntaxTree;
  readonly createAnchor: (request: { readonly position: number }) => Anchor;
};

const mapNameToBan = (request: { readonly name: string }): "shorthand" | "filler" | "ok" => {
  if (BANNED_SHORTHAND_NAMES.includes(request.name)) return "shorthand";
  if (BANNED_FILLER_NAMES.includes(request.name)) return "filler";
  return "ok";
};

const mapNodeToDeclaredName = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): DeclaredName => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isVariableDeclaration(node) || syntaxApi.isParameter(node)) {
    return { role: "scope-owner", name: node.name };
  }
  if (syntaxApi.isFunctionDeclaration(node))
    return node.name === undefined ? { role: "function" } : { role: "function", name: node.name };
  if (syntaxApi.isBindingElement(node)) return { role: "binding-element", name: node.name };
  return { role: "unnamed" };
};

const createNameHits = (
  request: NameSource & {
    readonly name: string;
    readonly position: number;
    readonly owner: number;
  },
): readonly DeclarationHit[] => {
  if (request.name.startsWith("_") || mapNameToBan(request) === "ok") return [];
  const snippet = sourceSnippetAt({ source: request.sourceFile.text, position: request.position });
  const anchor = request.createAnchor({ position: request.position });
  return request.bindings.map((binding) => ({
    owner: request.owner,
    hit: { check: binding.address, anchor, snippet },
  }));
};

const createNameObservers = (request: NameSource): SourceObservers => {
  const { syntaxApi, sourceFile } = request;
  const owners: number[] = [];
  const hits: DeclarationHit[] = [];
  return {
    readNode: ({ node }) => {
      const declared = mapNodeToDeclaredName({ syntaxApi, node });
      if (declared.role === "unnamed") return;
      const start = node.getStart(sourceFile);
      if (declared.role === "scope-owner") owners.push(start);
      const owner = declared.role === "binding-element" ? owners.at(-1) : start;
      const { name } = declared;
      if (owner === undefined || name === undefined || !syntaxApi.isIdentifier(name)) return;
      hits.push(
        ...createNameHits({
          ...request,
          name: name.text,
          position: name.getStart(sourceFile),
          owner,
        }),
      );
    },
    readNodeEnd: ({ node }) => {
      if (syntaxApi.isVariableDeclaration(node) || syntaxApi.isParameter(node)) owners.pop();
    },
    readHits: () => [...hits].sort((left, right) => left.owner - right.owner).map(({ hit }) => hit),
  };
};

const createPreparedFileCheck = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly syntaxApi: SyntaxApi;
  readonly file: string;
}): Result<PreparedFileCheck, PieceFailure> =>
  mapFileToSourceEligibility(request) === "excluded"
    ? { outcome: "ok", value: { kind: "skipped" } }
    : {
        outcome: "ok",
        value: {
          kind: "syntax",
          createObservers: ({ sourceFile, createAnchor }) =>
            createNameObservers({
              bindings: request.bindings,
              syntaxApi: request.syntaxApi,
              sourceFile,
              createAnchor,
            }),
        },
      };

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => createPreparedFileCheck({ bindings, syntaxApi, file }),
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
