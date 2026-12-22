import type { NameEndingOptions } from "../../../../domain/rule-set/check-options.ts";
import type { JsonValue } from "../../../../domain/settings/json-values/json-value.ts";
import type { NameEnding } from "../../../../domain/vocabulary/vocabulary.ts";

const FUNCTION_VALUE = "/^(?:ArrowFunctionExpression|FunctionExpression)$/";

const DOUBLE_FACTORY_CALL =
  'CallExpression[callee.object.name=/^(?:vi|jest)$/][callee.property.name="fn"]';

const CALLABLE_NAMES = [
  "FunctionDeclaration > Identifier.id",
  "TSDeclareFunction > Identifier.id",
  ':matches(MethodDefinition, TSAbstractMethodDefinition)[kind="method"] > Identifier.key',
  "TSMethodSignature > Identifier.key",
  'TSPropertySignature[typeAnnotation.typeAnnotation.type="TSFunctionType"] > Identifier.key',
  `PropertyDefinition[value.type=${FUNCTION_VALUE}] > Identifier.key`,
  `VariableDeclarator:not([id.typeAnnotation]) > ObjectExpression.init > Property[value.type=${FUNCTION_VALUE}] > Identifier.key`,
  `VariableDeclarator[init.type=${FUNCTION_VALUE}] > Identifier.id`,
  `VariableDeclarator[init.type="CallExpression"][init.callee.property.name=/^(?:fn|mock[A-Za-z]*)$/]:has(:matches(CallExpression.init, MemberExpression > CallExpression.object)${DOUBLE_FACTORY_CALL}) > Identifier.id`,
].join(", ");

const mapSparedNameToLookbehind = (request: {
  readonly name: string;
  readonly word: string;
}): string => {
  const [first = "", ...rest] = request.name.slice(0, -request.word.length);
  return `(?<![${first}${first.toLowerCase()}]${rest.join("")})`;
};

const mapNameEndingToRestriction = (ending: NameEnding): JsonValue => {
  const { word } = ending;
  const spared = ending.notEndingIn
    .filter((name) => name.endsWith(word) && name.length > word.length)
    .map((name) => mapSparedNameToLookbehind({ name, word }))
    .join("");
  return {
    selector: `:matches(${CALLABLE_NAMES})[name=/[a-z0-9]${spared}${word}$/]`,
    message: `A callable name does not end in ${word}; name it with a plain verb.`,
  };
};

export const mapNameEndingsToRestrictions = (options: NameEndingOptions): readonly JsonValue[] =>
  options.endings.map(mapNameEndingToRestriction);
