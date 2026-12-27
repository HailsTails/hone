import type { ProjectionKind } from "../../../../../application/ports/settings/settings-file-format.ts";
import { compareCodeUnits } from "../../../../../domain/code-unit-order.ts";
import { CHECK_ADDRESS_SEPARATOR } from "../../../../../domain/language-layer/check-address-text.ts";
import type { Specific } from "../../../../../domain/language-layer/specifics.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { compareFolderDepths } from "../../../../../domain/repository/repository-folder.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { RuleSetIdentity } from "../../../../../domain/rule-set/rule-set-identity-types.ts";
import { ownedNameText } from "../../../../../domain/rule-set/rule-set-identity.ts";
import type { AnsweredFile } from "../../../../../domain/runner/checks-run-report.ts";
import type { JsonValue } from "../../../../../domain/settings/json-values/json-value.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { escapedGlobPath } from "../../../protocol/check-scope/escaped-glob-path.ts";
import type { FolderOptions } from "../../../protocol/check-scope/folder-options.ts";
import {
  createFolderPatterns,
  createScopePatterns,
  SOURCE_FILES,
} from "../../../protocol/check-scope/scope-patterns.ts";
import type {
  ReusedRuleSource,
  RuleOptions,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { createEnabledRuleEntry } from "../eslint-port/governed-rules.ts";
import { CHECKS_PLUGIN_NAMESPACE } from "../hone-plugin/check-rule-id.ts";
import type { NamespaceRule } from "../pieces/namespace-sources.ts";
import { PROJECTION_TYPE_TEXT } from "../toolchain/eslint-major-boundary.ts";
import { createNamespacePluginText, type NamespacePluginText } from "./namespace-plugin-text.ts";
import type { ChecksProjectionOutputs } from "./projection-kinds.ts";

export type ProjectedCheck = {
  readonly ruleSet: RuleSetIdentity;
  readonly reported: readonly Specific[];
  readonly symptom: string;
  readonly check: string;
  readonly ruleId: string;
  readonly options: RuleOptions;
  readonly folderOptions?: readonly FolderOptions<JsonValue>[];
  readonly scope?: CheckScope;
  readonly reuses?: ReusedRuleSource;
  readonly sourceEdition?: Edition;
  readonly plugin?: ProjectedCheckPlugin;
};

export type ProjectedCheckPlugin =
  | {
      readonly namespace: string;
      readonly rule: string;
      readonly module: string;
      readonly pieceRoot: string;
    }
  | {
      readonly namespace: string;
      readonly rule: string;
      readonly reuses: ReusedRuleSource;
      readonly pieceRoot: string;
    };

export type ProjectedPlugin = {
  readonly namespace: string;
  readonly specifiers: readonly string[];
  readonly rules: readonly NamespaceRule[];
};

type PluginText = { readonly namespace: string; readonly text: NamespacePluginText };

type AnsweredGroup = { readonly reaches: readonly string[]; readonly files: readonly RepoPath[] };

type RuleEntry = { readonly ruleId: string; readonly entry: string };

export type ChecksTypedFiles = {
  readonly configuration: RepoPath;
  readonly checks: RepoPath;
};

export const mapChecksProjectionOutputsToTypedFiles = (request: {
  readonly outputs: ChecksProjectionOutputs;
}): ChecksTypedFiles => {
  switch (request.outputs.kind) {
    case "mjs":
      return {
        configuration: request.outputs.declaration,
        checks: request.outputs.checksDeclaration,
      };
    case "ts":
      return { configuration: request.outputs.configuration, checks: request.outputs.checks };
  }
};

const CHECKS_BLOCK = `${CHECKS_PLUGIN_NAMESPACE}/checks`;

const FOLDER_BLOCK = `${CHECKS_PLUGIN_NAMESPACE}/folder`;

const ANSWERED_BLOCK = `${CHECKS_PLUGIN_NAMESPACE}/answered`;

const LIST_SEPARATOR = ", ";

const quoted = (request: { readonly text: string }): string => JSON.stringify(request.text);

const rulesText = (request: { readonly rules: readonly RuleEntry[] }): string => {
  const entries = request.rules.map((rule) => `${quoted({ text: rule.ruleId })}: ${rule.entry}`);
  return entries.length === 0 ? "{}" : `{ ${entries.join(LIST_SEPARATOR)} }`;
};

const createEnabledEntry = (request: { readonly check: ProjectedCheck }): RuleEntry => ({
  ruleId: request.check.ruleId,
  entry: JSON.stringify(createEnabledRuleEntry({ options: request.check.options })),
});

const createSortedRules = (request: {
  readonly rules: readonly RuleEntry[];
}): readonly RuleEntry[] =>
  request.rules.toSorted((left, right) =>
    compareCodeUnits({ left: left.ruleId, right: right.ruleId }),
  );

const createModuleRules = (request: {
  readonly checks: readonly ProjectedCheck[];
}): readonly RuleEntry[] =>
  createSortedRules({
    rules: request.checks.map((check) =>
      check.scope === undefined
        ? createEnabledEntry({ check })
        : { ruleId: check.ruleId, entry: quoted({ text: "off" }) },
    ),
  });

const CHECKS_PLUGIN_CREATE = `${CHECKS_PLUGIN_NAMESPACE}_create`;

const CHECKS_PLUGIN_EDITIONS = `${CHECKS_PLUGIN_NAMESPACE}_editions`;

type EditionedRule = { readonly address: string; readonly edition: Edition };

const listEditionedRules = (request: {
  readonly checks: readonly ProjectedCheck[];
}): readonly EditionedRule[] =>
  request.checks
    .flatMap(({ plugin, sourceEdition, symptom, check }) =>
      plugin === undefined && sourceEdition !== undefined
        ? [{ address: `${symptom}${CHECK_ADDRESS_SEPARATOR}${check}`, edition: sourceEdition }]
        : [],
    )
    .toSorted((left, right) => compareCodeUnits({ left: left.address, right: right.address }));

const createEditionedRuleText = (request: { readonly rule: EditionedRule }): string => {
  const address = quoted({ text: request.rule.address });
  return `${address}: ${CHECKS_PLUGIN_EDITIONS}[${quoted({ text: request.rule.edition })}].rules[${address}]`;
};

const createChecksPluginText = (request: {
  readonly editioned: readonly EditionedRule[];
}): string => {
  if (request.editioned.length === 0) return CHECKS_PLUGIN_NAMESPACE;
  const rules = [
    `...${CHECKS_PLUGIN_NAMESPACE}.rules`,
    ...request.editioned.map((rule) => createEditionedRuleText({ rule })),
  ].join(LIST_SEPARATOR);
  return `${quoted({ text: CHECKS_PLUGIN_NAMESPACE })}: ${CHECKS_PLUGIN_CREATE}({ namespace: ${quoted({ text: CHECKS_PLUGIN_NAMESPACE })}, rules: { ${rules} } })`;
};

const createChecksBlock = (request: {
  readonly typedFiles: readonly string[];
  readonly checks: readonly ProjectedCheck[];
  readonly editioned: readonly EditionedRule[];
  readonly plugins: readonly PluginText[];
}): string => {
  const entries = [
    createChecksPluginText(request),
    ...request.plugins.map(
      ({ namespace, text }) => `${quoted({ text: namespace })}: ${text.plugin}`,
    ),
  ];
  const typedFiles = request.typedFiles.map((file) => quoted({ text: file })).join(LIST_SEPARATOR);
  return `{ name: ${quoted({ text: CHECKS_BLOCK })}, files: [${quoted({ text: SOURCE_FILES })}], ignores: [${typedFiles}], plugins: { ${entries.join(LIST_SEPARATOR)} }, rules: ${rulesText({ rules: createModuleRules(request) })} }`;
};

const reachOfAnswer = (request: { readonly answer: AnsweredFile }): string =>
  ownedNameText({
    ruleSet: request.answer.ruleSet,
    name:
      request.answer.check === undefined
        ? request.answer.symptom
        : `${request.answer.symptom}${CHECK_ADDRESS_SEPARATOR}${request.answer.check}`,
  });

const reachesOfCheck = (request: { readonly check: ProjectedCheck }): readonly string[] =>
  [
    request.check.symptom,
    `${request.check.symptom}${CHECK_ADDRESS_SEPARATOR}${request.check.check}`,
  ].map((name) => ownedNameText({ ruleSet: request.check.ruleSet, name }));

const answeredGroupsOf = (request: {
  readonly checks: readonly ProjectedCheck[];
  readonly answered: readonly AnsweredFile[];
}): readonly AnsweredGroup[] => {
  const projectedReaches = new Set(request.checks.flatMap((check) => reachesOfCheck({ check })));
  const projectedAnswers = request.answered.filter((answer) =>
    projectedReaches.has(reachOfAnswer({ answer })),
  );
  const reachesByFile = [...Map.groupBy(projectedAnswers, (answer) => answer.file)].map(
    ([file, answers]) => ({
      file,
      reaches: [...new Set(answers.map((answer) => reachOfAnswer({ answer })))].toSorted(),
    }),
  );
  return [...Map.groupBy(reachesByFile, (entry) => entry.reaches.join(LIST_SEPARATOR))]
    .map(([reaches, entries]) => ({
      reaches: reaches.split(LIST_SEPARATOR),
      files: entries.map((entry) => entry.file).toSorted(),
    }))
    .toSorted((left, right) =>
      compareCodeUnits({
        left: left.reaches.join(LIST_SEPARATOR),
        right: right.reaches.join(LIST_SEPARATOR),
      }),
    );
};

type ProjectionBlock = {
  readonly name: string;
  readonly files: readonly string[];
  readonly ignores?: readonly string[];
  readonly rules: readonly RuleEntry[];
};

const BLOCK_INDENT = "  ";

const ENTRY_INDENT = `${BLOCK_INDENT}${BLOCK_INDENT}`;

const createEntryLinesText = (request: {
  readonly open: string;
  readonly close: string;
  readonly entries: readonly string[];
}): string =>
  `${request.open}\n${request.entries.map((entry) => `${ENTRY_INDENT}${entry},\n`).join("")}${BLOCK_INDENT}${request.close}`;

const createListLineText = (request: {
  readonly key: string;
  readonly texts: readonly string[];
}): string =>
  `${BLOCK_INDENT}${request.key}: ${createEntryLinesText({ open: "[", close: "]", entries: request.texts.map((text) => quoted({ text })) })},\n`;

const createProjectionBlockText = (request: { readonly block: ProjectionBlock }): string => {
  const rules = createEntryLinesText({
    open: "{",
    close: "}",
    entries: request.block.rules.map((rule) => `${quoted({ text: rule.ruleId })}: ${rule.entry}`),
  });
  const ignores =
    request.block.ignores === undefined
      ? ""
      : createListLineText({ key: "ignores", texts: request.block.ignores });
  return `{\n${BLOCK_INDENT}name: ${quoted({ text: request.block.name })},\n${createListLineText({ key: "files", texts: request.block.files })}${ignores}${BLOCK_INDENT}rules: ${rules},\n}`;
};

const answeredBlock = (request: {
  readonly group: AnsweredGroup;
  readonly checks: readonly ProjectedCheck[];
}): string => {
  const offRules = request.checks
    .filter((check) =>
      reachesOfCheck({ check }).some((reach) => request.group.reaches.includes(reach)),
    )
    .map((check) => ({ ruleId: check.ruleId, entry: quoted({ text: "off" }) }))
    .toSorted((left, right) => compareCodeUnits({ left: left.ruleId, right: right.ruleId }));
  return createProjectionBlockText({
    block: {
      name: `${ANSWERED_BLOCK}/${request.group.reaches.join(LIST_SEPARATOR)}`,
      files: request.group.files.map((file) => escapedGlobPath({ path: file })),
      rules: offRules,
    },
  });
};

const CHECKS_IMPORT_NAME = "checks";

const PROJECTION_NAME = "projection";

const createExportedListText = (request: {
  readonly kind: ProjectionKind;
  readonly name: string;
  readonly entries: readonly string[];
}): string => {
  const list = `[${request.entries.join(",\n")}]`;
  switch (request.kind) {
    case "mjs":
      return `export default ${list};\n`;
    case "ts":
      return `const ${request.name}: ${PROJECTION_TYPE_TEXT} = ${list};\nexport default ${request.name};\n`;
  }
};

export const createChecksModuleText = (request: {
  readonly kind: ProjectionKind;
  readonly typedFiles: readonly string[];
  readonly pluginImport: string;
  readonly namespacePluginImport: string;
  readonly plugins?: readonly ProjectedPlugin[];
  readonly checks: readonly ProjectedCheck[];
}): string => {
  const plugins = (request.plugins ?? []).map(({ namespace, specifiers, rules }, index) => ({
    namespace,
    text: createNamespacePluginText({
      namespace,
      importName: `plugin${index}`,
      namespacePluginSpecifier: request.namespacePluginImport,
      specifiers,
      rules,
    }),
  }));
  const editioned = listEditionedRules(request);
  const createImport =
    editioned.length === 0
      ? []
      : [`import ${CHECKS_PLUGIN_CREATE} from ${quoted({ text: request.namespacePluginImport })};`];
  const imports = [...createImport, ...plugins.flatMap(({ text }) => text.imports)].map(
    (line) => `${line}\n`,
  );
  const block = createChecksBlock({
    typedFiles: request.typedFiles,
    checks: request.checks,
    editioned,
    plugins,
  });
  const pluginBinding =
    editioned.length === 0
      ? CHECKS_PLUGIN_NAMESPACE
      : `${CHECKS_PLUGIN_NAMESPACE}, { editions as ${CHECKS_PLUGIN_EDITIONS} }`;
  return `import ${pluginBinding} from ${quoted({ text: request.pluginImport })};\n${imports.join("")}${createExportedListText({ kind: request.kind, name: CHECKS_IMPORT_NAME, entries: [block] })}`;
};

const createScopedBlocks = (request: {
  readonly checks: readonly ProjectedCheck[];
  readonly typedFiles: readonly string[];
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] =>
  [...Map.groupBy(request.checks, (check) => check.scope)]
    .flatMap(([scope, checks]) => {
      if (scope === undefined) return [];
      const patterns = createScopePatterns({ ...request, scope });
      if (patterns.reach === "nothing") return [];
      const rules = createSortedRules({
        rules: checks.map((check) => createEnabledEntry({ check })),
      });
      return [
        {
          scope,
          text: createProjectionBlockText({
            block: {
              name: `${CHECKS_BLOCK}/${scope}`,
              files: patterns.files,
              ignores: [...patterns.ignores, ...request.typedFiles],
              rules,
            },
          }),
        },
      ];
    })
    .toSorted((left, right) => compareCodeUnits({ left: left.scope, right: right.scope }))
    .map((block) => block.text);

const createFolderBlocks = (request: {
  readonly checks: readonly ProjectedCheck[];
  readonly typedFiles: readonly string[];
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] =>
  [
    ...Map.groupBy(
      request.checks.flatMap((check) =>
        (check.folderOptions ?? []).map(({ folder, options }) => ({ folder, check, options })),
      ),
      ({ folder }) => folder,
    ),
  ]
    .toSorted(([left], [right]) => compareFolderDepths({ left, right }))
    .flatMap(([folder, entries]) => {
      const files = createFolderPatterns({ folder, sliceDirectory: request.sliceDirectory });
      return files.length === 0
        ? []
        : [
            createProjectionBlockText({
              block: {
                name: `${FOLDER_BLOCK}/${folder}`,
                files,
                ignores: request.typedFiles,
                rules: createSortedRules({
                  rules: entries.map(({ check, options }) =>
                    createEnabledEntry({ check: { ...check, options } }),
                  ),
                }),
              },
            }),
          ];
    });

export const createChecksProjectionText = (request: {
  readonly kind: ProjectionKind;
  readonly checksImport: string;
  readonly typedFiles: readonly string[];
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
  readonly checks: readonly ProjectedCheck[];
  readonly answered: readonly AnsweredFile[];
}): string => {
  const entries = [
    `...${CHECKS_IMPORT_NAME}`,
    ...createScopedBlocks(request),
    ...createFolderBlocks(request),
    ...answeredGroupsOf(request).map((group) => answeredBlock({ group, checks: request.checks })),
  ];
  return `import ${CHECKS_IMPORT_NAME} from ${quoted({ text: request.checksImport })};\n${createExportedListText({ kind: request.kind, name: PROJECTION_NAME, entries })}`;
};
