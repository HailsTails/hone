import type { LayerRole } from "../../../../../domain/settings/conventions.ts";
import type { ConfinedModule, ReportConfinedUse } from "../../runner/pieces/confinement.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

export const SCHEMA_CHECK = "schema-past-its-adapter#schema-use";
const SCHEMA_LIBRARIES: ReadonlySet<string> = new Set([
  "zod",
  "valibot",
  "yup",
  "io-ts",
  "ajv",
  "typebox",
  "@sinclair/typebox",
]);

export const createSchemaReader = ({
  parties,
  role,
  syntaxApi,
  sourceFile,
  report,
}: {
  readonly parties: readonly ConfinedModule[];
  readonly role: LayerRole | undefined;
  readonly syntaxApi: SyntaxApi;
  readonly sourceFile: SyntaxTree;
  readonly report: ReportConfinedUse;
}) => {
  const schemas =
    role === "adapters" || role === "root"
      ? []
      : parties.filter(({ binding }) => binding.address === SCHEMA_CHECK);
  const readInference = (node: SyntaxNode) => {
    if (schemas.length === 0 || !syntaxApi.isTypeReferenceNode(node)) return;
    const name = node.typeName;
    if (
      !syntaxApi.isQualifiedName(name) ||
      !syntaxApi.isIdentifier(name.left) ||
      name.left.text !== "z" ||
      name.right.text !== "infer"
    )
      return;
    report({
      bindings: schemas.map(({ binding }) => binding),
      position: node.getStart(sourceFile),
      evidence: { snippet: "z.infer type outside its schema adapter" },
    });
  };

  const readImport = ({
    party,
    specifier,
    position,
  }: {
    readonly party: string;
    readonly specifier: string;
    readonly position: number;
  }) => {
    const matches = schemas.filter(
      ({ packageNames }) => SCHEMA_LIBRARIES.has(party) || packageNames.includes(party),
    );
    if (matches.length > 0)
      report({
        bindings: matches.map(({ binding }) => binding),
        position,
        evidence: { snippet: "schema import outside its adapter: " + specifier },
      });
  };
  return { readInference, readImport };
};
