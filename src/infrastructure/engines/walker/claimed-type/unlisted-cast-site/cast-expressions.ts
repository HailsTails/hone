import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import {
  anyBearingOf,
  assertionOf,
  type CastShape,
  castShapeOf,
  castSnippetAt,
  mapAssertionToUnknownOperand,
} from "../../runner/pieces/cast-shape.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";
import { mapTypeNodeToTargetText } from "./cast-target.ts";

const THROUGH_UNKNOWN_MESSAGE = "cast through unknown — check the value's shape at runtime instead";

const TARGET_EDITION: WrittenEdition = "2";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (mapFileToFolderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const reportedSnippet = (request: {
  readonly shape: CastShape;
  readonly snippet: string;
}): string =>
  request.shape === "through-unknown"
    ? `${THROUGH_UNKNOWN_MESSAGE}: ${request.snippet}`
    : request.snippet;

type CastHit = Omit<PieceHit, "check" | "specifics"> & { readonly target: string };

type Absorbing = "absorbed" | "own-cast";

type Cast = { readonly hit: CastHit | undefined; readonly unknownHalf: SyntaxNode | undefined };

const mapNodeToCast = (request: {
  readonly node: SyntaxNode;
  readonly sourceFile: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
  readonly createAnchor: (request: { readonly position: number }) => Anchor;
}): Cast | undefined => {
  const { node, sourceFile, syntaxApi } = request;
  const assertion = assertionOf({ node, syntaxApi });
  if (assertion === undefined) return undefined;
  const unknownHalf = mapAssertionToUnknownOperand({ assertion, syntaxApi })?.node;
  if (anyBearingOf({ typeNode: assertion.type, syntaxApi }) === "any-bearing") {
    return { hit: undefined, unknownHalf };
  }
  const shape = castShapeOf({ assertion, syntaxApi });
  if (shape === "const-assertion") return undefined;
  const position = node.getStart(sourceFile);
  return {
    hit: {
      anchor: request.createAnchor({ position }),
      snippet: reportedSnippet({ shape, snippet: castSnippetAt({ sourceFile, position }) }),
      target: mapTypeNodeToTargetText({ typeNode: assertion.type, sourceFile, syntaxApi }),
    },
    unknownHalf,
  };
};

const mapCastToHits = (request: {
  readonly binding: CheckBinding;
  readonly hit: CastHit;
  readonly absorbing: Absorbing;
}): readonly PieceHit[] => {
  const { binding, hit } = request;
  const { anchor, snippet } = hit;
  if (mapEditionToReach({ edition: binding.edition, introducedIn: TARGET_EDITION }) !== "reached") {
    return [{ check: binding.address, anchor, snippet }];
  }
  return request.absorbing === "absorbed"
    ? []
    : [{ check: binding.address, anchor, snippet, specifics: { "target-type": hit.target } }];
};

const mapCastToPieceHits = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly cast: Cast;
  readonly absorbing: Absorbing;
}): readonly PieceHit[] => {
  const { hit } = request.cast;
  return hit === undefined
    ? []
    : request.bindings.flatMap((binding) =>
        mapCastToHits({ binding, hit, absorbing: request.absorbing }),
      );
};

export const check: WalkerPiece = {
  createCheck: ({ bindings, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (sourceEligibility({ file }) === "excluded") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        return {
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const hits: PieceHit[] = [];
              const absorbed = new Set<SyntaxNode>();
              return {
                readNode: ({ node }) => {
                  const cast = mapNodeToCast({ node, sourceFile, syntaxApi, createAnchor });
                  if (cast === undefined) return;
                  if (cast.unknownHalf !== undefined) absorbed.add(cast.unknownHalf);
                  const absorbing: Absorbing = absorbed.has(node) ? "absorbed" : "own-cast";
                  hits.push(...mapCastToPieceHits({ bindings, cast, absorbing }));
                },
                readHits: () => hits,
              };
            },
          },
        };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
