import type {
  OffBlock,
  OffBlockScope,
} from "../../../../../application/ports/engine/projection-steps.ts";
import { escapedGlobPath } from "../../../protocol/check-scope/escaped-glob-path.ts";
import { SOURCE_FILES } from "../../../protocol/check-scope/scope-patterns.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { NamespaceRule } from "../pieces/namespace-sources.ts";
import { enabledRuleEntry, reservedNamespace } from "../toolchain/eslint-instance.ts";
import { createNamespacePluginText, type NamespacePluginText } from "./namespace-plugin-text.ts";

export type ProjectedRule = {
  readonly ruleId: string;
  readonly options: RuleOptions;
};

export type ProjectedPiece = {
  readonly pluginNamespace: string;
  readonly pluginImports: readonly string[];
  readonly pluginRules: readonly NamespaceRule[];
  readonly rules: readonly ProjectedRule[];
};

type RuleLine = { readonly ruleId: string; readonly entry: string };

const compareCodeUnits = (request: { readonly left: string; readonly right: string }): number => {
  if (request.left < request.right) {
    return -1;
  }
  return request.left > request.right ? 1 : 0;
};

const quoted = (request: { readonly text: string }): string => JSON.stringify(request.text);

const rulesLine = (request: { readonly rules: readonly RuleLine[] }): string =>
  `    rules: { ${[...request.rules]
    .sort((left, right) => compareCodeUnits({ left: left.ruleId, right: right.ruleId }))
    .map((rule) => `${quoted({ text: rule.ruleId })}: ${rule.entry}`)
    .join(", ")} },`;

const enabledLine = (request: { readonly rule: ProjectedRule }): RuleLine => ({
  ruleId: request.rule.ruleId,
  entry: JSON.stringify(enabledRuleEntry({ options: request.rule.options })),
});

const offLines = (request: { readonly ruleIds: readonly string[] }): readonly RuleLine[] =>
  request.ruleIds.map((ruleId) => ({ ruleId, entry: quoted({ text: "off" }) }));

const blockText = (request: { readonly lines: readonly string[] }): string =>
  ["  {", ...request.lines, "  },"].join("\n");

const createPieceBlock = (request: {
  readonly piece: ProjectedPiece;
  readonly plugin: string;
}): string =>
  blockText({
    lines: [
      `    name: ${quoted({ text: `${reservedNamespace}/piece/${request.piece.pluginNamespace}` })},`,
      `    files: [${quoted({ text: SOURCE_FILES })}],`,
      `    plugins: { ${quoted({ text: request.piece.pluginNamespace })}: ${request.plugin} },`,
      rulesLine({ rules: request.piece.rules.map((rule) => enabledLine({ rule })) }),
    ],
  });

const createScopeLines = (request: { readonly scope: OffBlockScope }): readonly string[] => {
  const { scope } = request;
  switch (scope.kind) {
    case "every-file":
      return [];
    case "files":
      return [
        "    files: [",
        ...scope.files.map((file) => `      ${quoted({ text: escapedGlobPath({ path: file }) })},`),
        "    ],",
      ];
  }
};

const createOffBlockText = (request: { readonly block: OffBlock }): string =>
  blockText({
    lines: [
      `    name: ${quoted({ text: `${reservedNamespace}/${request.block.category}/${request.block.label}` })},`,
      ...createScopeLines({ scope: request.block.scope }),
      rulesLine({ rules: offLines({ ruleIds: request.block.ruleIds }) }),
    ],
  });

const sortedPieces = (request: {
  readonly pieces: readonly ProjectedPiece[];
}): readonly ProjectedPiece[] =>
  [...request.pieces].sort((left, right) =>
    compareCodeUnits({ left: left.pluginNamespace, right: right.pluginNamespace }),
  );

type PieceText = { readonly piece: ProjectedPiece; readonly text: NamespacePluginText };

const mapPiecesToTexts = (request: {
  readonly pieces: readonly ProjectedPiece[];
  readonly namespacePluginSpecifier: string;
}): readonly PieceText[] =>
  request.pieces.map((piece, index) => ({
    piece,
    text: createNamespacePluginText({
      namespace: piece.pluginNamespace,
      importName: `piece${index}`,
      namespacePluginSpecifier: request.namespacePluginSpecifier,
      specifiers: piece.pluginImports,
      rules: piece.pluginRules,
    }),
  }));

const createConfigBlocks = (request: {
  readonly texts: readonly PieceText[];
  readonly offBlocks: readonly OffBlock[];
}): readonly string[] => [
  ...request.texts.map(({ piece, text }) => createPieceBlock({ piece, plugin: text.plugin })),
  ...request.offBlocks.map((block) => createOffBlockText({ block })),
];

export const createProjectionText = (request: {
  readonly selectedPieces: readonly ProjectedPiece[];
  readonly offBlocks: readonly OffBlock[];
  readonly namespacePluginSpecifier: string;
}): string => {
  const pieces = sortedPieces({ pieces: request.selectedPieces });
  const texts = mapPiecesToTexts({
    pieces,
    namespacePluginSpecifier: request.namespacePluginSpecifier,
  });
  const imports = texts.flatMap(({ text }) => text.imports);
  const blocks = createConfigBlocks({ texts, offBlocks: request.offBlocks });
  return `${imports.join("\n")}\n\nexport default [\n${blocks.join("\n")}\n];\n`;
};
