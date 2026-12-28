import { mapImportToRepoPath } from "../../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckHit } from "../../../../../domain/runner/check-observations.ts";
import { mapNodeToWrittenImports } from "../../runner/import-specifier-sites.ts";
import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { sourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import { findSatisfiesOperand } from "../../runner/pieces/syntax-satisfies.ts";
import type { PieceHit, WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

type Members = ReadonlySet<string>;

type ListPlace = "choice-set" | "value";

type Restatement = {
  readonly members: Members;
  readonly hit: Omit<PieceHit, "check">;
};

type FileLists = {
  readonly file: RepoPath;
  readonly unions: readonly Members[];
  readonly restatements: readonly Restatement[];
  readonly imports: readonly RepoPath[];
};

const ENUM_METHOD = "enum";

const createMembers = (texts: readonly string[]): Members | undefined => {
  const members = new Set(texts);
  return members.size === texts.length ? members : undefined;
};

const readUnionMembers = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): Members | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isTypeAliasDeclaration(node) || !syntaxApi.isUnionTypeNode(node.type)) {
    return undefined;
  }
  const texts = node.type.types.flatMap((member) =>
    syntaxApi.isLiteralTypeNode(member) && syntaxApi.isStringLiteral(member.literal)
      ? [member.literal.text]
      : [],
  );
  return texts.length === node.type.types.length ? createMembers(texts) : undefined;
};

const mapWrapperToOuter = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode => {
  const { syntaxApi, node } = request;
  const { parent } = node;
  return syntaxApi.isParenthesizedExpression(parent) ||
    syntaxApi.isAsExpression(parent) ||
    findSatisfiesOperand({ node: parent, syntaxApi }) === node
    ? mapWrapperToOuter({ syntaxApi, node: parent })
    : node;
};

const mapListToPlace = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): ListPlace => {
  const { syntaxApi } = request;
  const outer = mapWrapperToOuter(request);
  const { parent } = outer;
  if (
    syntaxApi.isCallExpression(parent) &&
    parent.arguments[0] === outer &&
    syntaxApi.isPropertyAccessExpression(parent.expression) &&
    parent.expression.name.text === ENUM_METHOD
  ) {
    return "choice-set";
  }
  return syntaxApi.isVariableDeclaration(parent) &&
    syntaxApi.isVariableStatement(parent.parent.parent) &&
    syntaxApi.isSourceFile(parent.parent.parent.parent)
    ? "choice-set"
    : "value";
};

const readListMembers = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): Members | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isArrayLiteralExpression(node) || mapListToPlace(request) === "value") {
    return undefined;
  }
  const texts = node.elements.flatMap((element) =>
    syntaxApi.isStringLiteral(element) || syntaxApi.isNoSubstitutionTemplateLiteral(element)
      ? [element.text]
      : [],
  );
  return texts.length === node.elements.length ? createMembers(texts) : undefined;
};

const compareMembers = (request: {
  readonly union: Members;
  readonly list: Members;
}): "same" | "different" =>
  request.union.size === request.list.size &&
  [...request.list].every((member) => request.union.has(member))
    ? "same"
    : "different";

const createFileLists = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly file: RepoPath;
  readonly files: ReadonlySet<string>;
  readonly nodes: readonly SyntaxNode[];
  readonly sourceFile: SyntaxTree;
  readonly createAnchor: (request: { readonly position: number }) => PieceHit["anchor"];
}): FileLists => {
  const { syntaxApi, file, files, nodes, sourceFile, createAnchor } = request;
  return {
    file,
    unions: nodes.flatMap((node) => {
      const members = readUnionMembers({ syntaxApi, node });
      return members === undefined ? [] : [members];
    }),
    restatements: nodes.flatMap((node) => {
      const members = readListMembers({ syntaxApi, node });
      return members === undefined
        ? []
        : [
            {
              members,
              hit: {
                anchor: createAnchor({ position: node.getStart(sourceFile) }),
                snippet: sourceSnippetOf(node.getText(sourceFile)),
              },
            },
          ];
    }),
    imports: nodes.flatMap((node) =>
      mapNodeToWrittenImports({ syntaxApi, tree: sourceFile, node }).flatMap(({ specifier }) => {
        const target =
          specifier.site === "literal"
            ? mapImportToRepoPath({
                importer: file,
                specifier: specifier.text,
                files,
                reach: { reach: "relative" },
              })
            : undefined;
        return target === undefined ? [] : [target];
      }),
    ),
  };
};

const createRestatementHits = (request: {
  readonly addresses: readonly CheckHit["check"][];
  readonly filesLists: readonly FileLists[];
}): readonly CheckHit[] => {
  const unionsByFile = new Map(request.filesLists.map(({ file, unions }) => [file, unions]));
  return request.filesLists.flatMap(({ file, restatements, imports }) => {
    const reached = [file, ...imports].flatMap((reach) => unionsByFile.get(reach) ?? []);
    return restatements
      .filter(({ members }) =>
        reached.some((union) => compareMembers({ union, list: members }) === "same"),
      )
      .flatMap(({ hit }) => request.addresses.map((check) => ({ ...hit, check, file })));
  });
};

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({ bindings, repository, syntaxApi }) => {
    const files: ReadonlySet<string> = new Set(repository.files);
    const filesLists: FileLists[] = [];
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
                    const nodes: SyntaxNode[] = [];
                    return {
                      readNode: ({ node }) => {
                        nodes.push(node);
                      },
                      readHits: () => {
                        filesLists.push(
                          createFileLists({
                            syntaxApi,
                            file,
                            files,
                            nodes,
                            sourceFile,
                            createAnchor,
                          }),
                        );
                        return [];
                      },
                    };
                  },
                },
              },
        readHits: () => ({
          outcome: "ok",
          value: createRestatementHits({
            addresses: bindings.map(({ address }) => address),
            filesLists,
          }),
        }),
      },
    };
  },
};
