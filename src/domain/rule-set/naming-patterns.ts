import type {
  IdentifierCasing,
  IdentifierCasingChoices,
  IdentifierKind,
} from "../settings/casing.ts";

export type NamingPatterns = Readonly<Record<IdentifierKind, string>>;

type NameShape = IdentifierCasing | "one capitalised word";

const mapShapeToExpression = (shape: NameShape): string => {
  switch (shape) {
    case "camelCase":
      return "[a-z0-9][A-Za-z0-9]*";
    case "PascalCase":
      return "[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*)";
    case "snake_case":
      return "[a-z0-9]+(?:_[a-z0-9]+)*";
    case "CONSTANT_CASE":
      return "[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*";
    case "one capitalised word":
      return "[A-Z][A-Z0-9]*";
  }
};

const createNamePattern = (request: {
  readonly edgeMarkers: "allowed" | "refused";
  readonly shapes: readonly NameShape[];
}): string => {
  const expressions = request.shapes.map(mapShapeToExpression).join("|");
  return request.edgeMarkers === "refused"
    ? `^(?:${expressions})$`
    : `^[_$]*(?:${expressions})?[_$]*$`;
};

export const createNamingPatterns = (choices: IdentifierCasingChoices): NamingPatterns => ({
  constant: createNamePattern({
    edgeMarkers: "refused",
    shapes: choices.constant ?? ["CONSTANT_CASE", "camelCase", "PascalCase"],
  }),
  variable: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.variable ?? ["camelCase", "PascalCase"],
  }),
  function: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.function ?? ["camelCase", "PascalCase"],
  }),
  globalFunction: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.globalFunction ?? ["camelCase", "PascalCase", "one capitalised word"],
  }),
  parameter: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.parameter ?? ["camelCase", "PascalCase"],
  }),
  type: createNamePattern({ edgeMarkers: "allowed", shapes: choices.type ?? ["PascalCase"] }),
  enumMember: createNamePattern({
    edgeMarkers: "refused",
    shapes: choices.enumMember ?? ["CONSTANT_CASE"],
  }),
  classMember: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.classMember ?? ["camelCase"],
  }),
  staticMember: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.staticMember ?? ["camelCase", "CONSTANT_CASE"],
  }),
  objectProperty: createNamePattern({
    edgeMarkers: "refused",
    shapes: choices.objectProperty ?? ["camelCase"],
  }),
  objectMethod: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.objectMethod ?? ["camelCase"],
  }),
  typeProperty: createNamePattern({
    edgeMarkers: "refused",
    shapes: choices.typeProperty ?? ["camelCase", "PascalCase"],
  }),
  typeMethod: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.typeMethod ?? ["camelCase"],
  }),
  defaultImport: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.defaultImport ?? ["camelCase", "PascalCase", "CONSTANT_CASE"],
  }),
  namespaceImport: createNamePattern({
    edgeMarkers: "allowed",
    shapes: choices.namespaceImport ?? ["camelCase", "PascalCase"],
  }),
});
