import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { compactSourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { TypedFile, WholeRunWalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type {
  CallExpression,
  Expression,
  Signature,
  SignatureDeclaration,
  SyntaxApi,
  SyntaxNode,
  Type,
  TypeChecker,
  TypeReference,
} from "../../runner/toolchain/typescript-parse.ts";

type ExpressionRequest = { readonly syntaxApi: SyntaxApi; readonly expression: Expression };

const listUnreadCalls = ({
  syntaxApi,
  expression,
}: ExpressionRequest): readonly CallExpression[] => {
  if (syntaxApi.isCallExpression(expression)) return [expression];
  if (
    syntaxApi.isAwaitExpression(expression) ||
    syntaxApi.isParenthesizedExpression(expression) ||
    syntaxApi.isVoidExpression(expression)
  )
    return listUnreadCalls({ syntaxApi, expression: expression.expression });
  if (syntaxApi.isConditionalExpression(expression))
    return [expression.whenTrue, expression.whenFalse].flatMap((branch) =>
      listUnreadCalls({ syntaxApi, expression: branch }),
    );
  if (!syntaxApi.isBinaryExpression(expression)) return [];
  const { left, operatorToken, right } = expression;
  const { SyntaxKind } = syntaxApi;
  if (operatorToken.kind === SyntaxKind.CommaToken)
    return [left, right].flatMap((side) => listUnreadCalls({ syntaxApi, expression: side }));
  return operatorToken.kind === SyntaxKind.AmpersandAmpersandToken ||
    operatorToken.kind === SyntaxKind.BarBarToken ||
    operatorToken.kind === SyntaxKind.QuestionQuestionToken
    ? listUnreadCalls({ syntaxApi, expression: right })
    : [];
};

const listStatementCalls = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): readonly CallExpression[] => {
  const { syntaxApi, node } = request;
  const calls = syntaxApi.isExpressionStatement(node)
    ? [...listUnreadCalls({ syntaxApi, expression: node.expression })]
    : [];
  syntaxApi.forEachChild(node, (child) => {
    calls.push(...listStatementCalls({ syntaxApi, node: child }));
  });
  return calls;
};

type TypeRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly checker: TypeChecker;
  readonly call: CallExpression;
  readonly type: Type;
};

const mapTypeToOutcome = (request: TypeRequest): "outcome" | "other" => {
  const { syntaxApi, checker, call, type } = request;
  const { Object: ObjectType, Intersection, Literal } = syntaxApi.TypeFlags;
  const members = (type.isUnion() ? type.types : []).filter(
    ({ flags }) => (flags & (ObjectType | Intersection)) !== 0,
  );
  const [first] = members;
  if (first === undefined) return "other";
  const isToldApart = checker.getPropertiesOfType(first).some(({ name }) => {
    const literals = members.flatMap((member) => {
      const property = checker.getPropertyOfType(member, name);
      const held =
        property === undefined ? undefined : checker.getTypeOfSymbolAtLocation(property, call);
      return held !== undefined && (held.flags & Literal) !== 0 ? [checker.typeToString(held)] : [];
    });
    return literals.length === members.length && new Set(literals).size > 1;
  });
  return isToldApart ? "outcome" : "other";
};

type ReturnedOutcome = "outcome" | "outcome-list" | "other";

const OUTCOME_LIST_EDITION = "2";

const isArrayOrTuple = (checker: TypeChecker, type: Type): type is TypeReference =>
  checker.isArrayType(type) || checker.isTupleType(type);

const mapTypeToOutcomeOrList = (request: TypeRequest): ReturnedOutcome => {
  const outcome = mapTypeToOutcome(request);
  if (outcome === "outcome") return outcome;
  const { checker, type } = request;
  return isArrayOrTuple(checker, type) &&
    checker
      .getTypeArguments(type)
      .some((element) => mapTypeToOutcome({ ...request, type: element }) === "outcome")
    ? "outcome-list"
    : "other";
};

type SignatureRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly checker: TypeChecker;
  readonly signature: Signature;
};

const mapSignatureToHandedBack = (
  request: SignatureRequest & {
    readonly declaration: SignatureDeclaration;
    readonly declaredBy: "typescript" | "repository";
  },
): "handed-back" | "made" => {
  const { syntaxApi, checker, signature, declaration, declaredBy } = request;
  const { TypeParameter } = syntaxApi.TypeFlags;
  const handedIn = signature.parameters
    .map((parameter) => checker.getTypeOfSymbolAtLocation(parameter, declaration))
    .filter(({ flags }) => (flags & TypeParameter) !== 0);
  const returned = checker.getReturnTypeOfSignature(signature);
  const wrapped = declaredBy === "typescript" ? returned.aliasTypeArguments : undefined;
  const parts = returned.isIntersection() ? returned.types : (wrapped ?? [returned]);
  return parts.every((part) => handedIn.includes(part)) ? "handed-back" : "made";
};

const listConstraints = (
  request: Omit<SignatureRequest, "signature"> & { readonly parameter: Type },
): readonly Type[] => {
  const { syntaxApi, checker, parameter } = request;
  return (parameter.getSymbol()?.declarations ?? []).flatMap((declaration) =>
    syntaxApi.isTypeParameterDeclaration(declaration) && declaration.constraint !== undefined
      ? [checker.getTypeFromTypeNode(declaration.constraint)]
      : [],
  );
};

const mapSignatureToCollectionValue = (
  request: SignatureRequest & { readonly outcome: Exclude<ReturnedOutcome, "other"> },
): "held" | "other" => {
  const { syntaxApi, checker, signature, outcome } = request;
  const { TypeParameter, Undefined } = syntaxApi.TypeFlags;
  const own: readonly Type[] = signature.typeParameters ?? [];
  const returned = checker.getReturnTypeOfSignature(signature);
  const parts = returned.isUnion() ? returned.types : [returned];
  const members =
    outcome === "outcome-list"
      ? parts.flatMap((part) =>
          isArrayOrTuple(checker, part) ? checker.getTypeArguments(part) : [part],
        )
      : parts;
  return members.every((part) =>
    (own.includes(part) ? listConstraints({ syntaxApi, checker, parameter: part }) : [part]).some(
      ({ flags }) => (flags & (TypeParameter | Undefined)) !== 0,
    ),
  )
    ? "held"
    : "other";
};

const mapCallToOutcome = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly program: TypedFile["program"];
  readonly call: CallExpression;
  readonly mapReturnedType: (request: TypeRequest) => ReturnedOutcome;
}): ReturnedOutcome => {
  const { syntaxApi, program, call, mapReturnedType } = request;
  const checker = program.getTypeChecker();
  const returned = checker.getTypeAtLocation(call);
  const type = checker.getAwaitedType(returned) ?? returned;
  const outcome = mapReturnedType({ syntaxApi, checker, call, type });
  if (outcome === "other") return outcome;
  const declaration = checker.getResolvedSignature(call)?.declaration;
  if (declaration === undefined || syntaxApi.isJSDocSignature(declaration)) return outcome;
  const signature = checker.getSignatureFromDeclaration(declaration);
  if (signature === undefined) return outcome;
  const declaredBy = program.isSourceFileDefaultLibrary(declaration.getSourceFile())
    ? "typescript"
    : "repository";
  const isHeldCollectionValue =
    type === returned &&
    declaredBy === "typescript" &&
    mapSignatureToCollectionValue({ syntaxApi, checker, signature, outcome }) === "held";
  return isHeldCollectionValue ||
    mapSignatureToHandedBack({ syntaxApi, checker, signature, declaration, declaredBy }) ===
      "handed-back"
    ? "other"
    : outcome;
};

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi, generated = [] }) => {
    const listBindings = bindings.filter(
      ({ edition }) =>
        mapEditionToReach({ edition, introducedIn: OUTCOME_LIST_EDITION }) === "reached",
    );
    const mapReturnedType = listBindings.length === 0 ? mapTypeToOutcome : mapTypeToOutcomeOrList;
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) =>
          typeScriptSourceEligibility({ file }) === "skipped" ||
          mapFileToGeneratedFiles({ generated, file }) !== undefined
            ? { outcome: "ok", value: { kind: "skipped" } }
            : {
                outcome: "ok",
                value: {
                  kind: "typed",
                  mapTypesToHits: ({ program, sourceFile, createAnchor }) =>
                    listStatementCalls({ syntaxApi, node: sourceFile }).flatMap((call) => {
                      const outcome = mapCallToOutcome({
                        syntaxApi,
                        program,
                        call,
                        mapReturnedType,
                      });
                      if (outcome === "other") return [];
                      const reached = outcome === "outcome-list" ? listBindings : bindings;
                      const anchor = createAnchor({ position: call.getStart(sourceFile) });
                      const snippet = compactSourceSnippetOf(call.getText(sourceFile));
                      return reached.map(({ address }) => ({ check: address, anchor, snippet }));
                    }),
                },
              },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
