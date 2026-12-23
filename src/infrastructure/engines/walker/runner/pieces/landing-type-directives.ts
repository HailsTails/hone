import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import type {
  TypeLanding,
  TypeLandingRequest,
} from "../../../protocol/landing/landing-reading-types.ts";
import type {
  CommentRange,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
  TypeScriptParsePort,
} from "../toolchain/typescript-parse.ts";
import { type DirectiveEscape, mapCommentsToInlineDisables } from "./type-directives.ts";
import { createWalkerBinding, mapWalkerBindingToEscape } from "./walker-binding.ts";

type LandingTree = { readonly tree: SyntaxTree; readonly syntaxApi: SyntaxApi };

const mapNodeToCommentRanges = (
  request: LandingTree & { readonly node: SyntaxNode },
): readonly CommentRange[] => [
  ...(request.syntaxApi.getLeadingCommentRanges(request.tree.text, request.node.pos) ?? []),
  ...(request.syntaxApi.getTrailingCommentRanges(request.tree.text, request.node.end) ?? []),
  ...request.node
    .getChildren(request.tree)
    .flatMap((node) => mapNodeToCommentRanges({ ...request, node })),
];

const mapTreeToCommentRanges = (request: LandingTree): readonly CommentRange[] => [
  ...new Map(
    mapNodeToCommentRanges({ ...request, node: request.tree }).map((range) => [range.pos, range]),
  ).values(),
];

const mapBindingToEscapes = (binding: CheckBinding): readonly DirectiveEscape[] => {
  if (binding.engine !== "walker") return [];
  const walkerBinding = createWalkerBinding({ binding });
  if (walkerBinding.outcome === "failed") return [];
  const escape = mapWalkerBindingToEscape({ walkerBinding: walkerBinding.value });
  return escape.directives.length === 0 ? [] : [escape];
};

const mapLandingToTypeDirectives = (
  request: LandingTree & {
    readonly file: RepoPath;
    readonly comments: readonly CommentRange[];
    readonly escapes: readonly DirectiveEscape[];
  },
): readonly CheckNativeException[] =>
  mapCommentsToInlineDisables({
    sourceFile: request.tree,
    syntaxApi: request.syntaxApi,
    file: request.file,
    comments: request.comments,
    escapes: request.escapes,
    anchorAt: ({ position }) => {
      const location = request.tree.getLineAndCharacterOfPosition(position);
      return { line: location.line + 1, column: location.character };
    },
  });

export const createLandingDirectivesReader = (reading: {
  readonly parse: TypeScriptParsePort;
  readonly bindings: readonly CheckBinding[];
}): ((request: TypeLandingRequest) => TypeLanding) => {
  const escapes = reading.bindings.flatMap(mapBindingToEscapes);
  return (request) => {
    const { syntaxApi } = reading.parse;
    const tree = reading.parse.parse({ fileName: request.file, source: request.text });
    const ranges = mapTreeToCommentRanges({ tree, syntaxApi });
    return {
      comments: ranges.map((range) => {
        const location = tree.getLineAndCharacterOfPosition(range.pos);
        return {
          text: tree.text.slice(range.pos, range.end).trim(),
          line: location.line + 1,
          column: location.character + 1,
        };
      }),
      exceptions: mapLandingToTypeDirectives({
        tree,
        syntaxApi,
        file: request.file,
        comments: ranges,
        escapes,
      }),
    };
  };
};
