import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import type {
  CommentRange,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
  TypeScriptParsePort,
} from "../toolchain/typescript-parse.ts";
import { type DirectiveEscape, mapCommentsToInlineDisables } from "./type-directives.ts";
import { walkerPieceSettingsSchema } from "./walker-check-schema.ts";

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
  const settings = walkerPieceSettingsSchema.safeParse(binding.settings);
  const directives = settings.success ? (settings.data.escapingDirectives ?? []) : [];
  return directives.length === 0 ? [] : [{ check: binding.address, directives }];
};

const mapLandingToTypeDirectives = (
  request: LandingTree & {
    readonly file: RepoPath;
    readonly comments: readonly CommentRange[];
    readonly bindings: readonly CheckBinding[];
  },
): readonly CheckNativeException[] =>
  mapCommentsToInlineDisables({
    sourceFile: request.tree,
    syntaxApi: request.syntaxApi,
    file: request.file,
    comments: request.comments,
    escapes: request.bindings.flatMap(mapBindingToEscapes),
    anchorAt: ({ position }) => {
      const location = request.tree.getLineAndCharacterOfPosition(position);
      return { line: location.line + 1, column: location.character };
    },
  });

export type LandingComment = {
  readonly text: string;
  readonly line: number;
  readonly column: number;
};

export type LandingTypeDirectives = {
  readonly comments: readonly LandingComment[];
  readonly exceptions: readonly CheckNativeException[];
};

export type ReadLandingTypeDirectives = (request: {
  readonly file: RepoPath;
  readonly text: string;
  readonly bindings: readonly CheckBinding[];
}) => LandingTypeDirectives;

export const createLandingDirectivesReader =
  (ports: { readonly parse: TypeScriptParsePort }): ReadLandingTypeDirectives =>
  (request) => {
    const { syntaxApi } = ports.parse;
    const tree = ports.parse.parse({ fileName: request.file, source: request.text });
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
        bindings: request.bindings,
      }),
    };
  };
