import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { compareCodeUnits } from "../../../../../domain/code-unit-order.ts";
import { mapTextToCheckNames } from "../../../../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { compareFolderDepths } from "../../../../../domain/repository/repository-folder.ts";
import { CHECK_SCOPES } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import { compareRuleSets } from "../../../../../domain/rule-set/rule-set-facts.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type {
  AnsweredFile,
  ProjectedFile,
} from "../../../../../domain/runner/checks-run-report.ts";
import type { GeneratedFiles } from "../../../../../domain/settings/conventions.ts";
import type { ReadonlyJsonValue } from "../../../../../domain/settings/json-values/json-value.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import {
  createFolderPatterns,
  createScopePatterns,
  createTestPatterns,
  SOURCE_FILES,
} from "../../../protocol/check-scope/scope-patterns.ts";
import type { CoveringTsconfig } from "../../../protocol/toolchain/tsconfig-coverage.ts";
import { mapRuleToStrictness } from "../rule-strictness.ts";
import { mapRulesToTypeNeed, type SelectedOxlintRule } from "../selected-rule.ts";
import { listLooselyTyped } from "../toolchain/strictness-coverage.ts";
import { createScopeFileName, type ProjectionScope } from "./scopes.ts";
import { createTypeReach } from "./type-reach.ts";
import { createUnjudgedPatterns } from "./unjudged-patterns.ts";

export type ProjectionRule = { readonly binding: CheckBinding; readonly rule: SelectedOxlintRule };

type ConfigRule = readonly ["error", ...ReadonlyJsonValue[]] | "off";

export type OxlintProjectionConfig = {
  readonly options?: { readonly typeAware: true };
  readonly jsPlugins: readonly { readonly name: string; readonly specifier: string }[];
  readonly overrides: readonly OxlintOverride[];
};

type OxlintOverride = {
  readonly files: readonly string[];
  readonly excludeFiles?: readonly string[];
  readonly rules: Readonly<Record<string, ConfigRule>>;
};

const pluginSpecifier = (request: {
  readonly path: PathPort;
  readonly installRoot: string;
  readonly root: string;
  readonly module: string;
}): string => {
  const packaged = request.path.relative({ from: request.installRoot, to: request.module });
  if (
    packaged.relation === "within-root" &&
    !packaged.path.startsWith("..") &&
    packaged.path.endsWith(".js")
  ) {
    return `${TOOL_IDENTITY.packageName}/${packaged.path.replaceAll("\\", "/")}`;
  }
  const relative = request.path.relative({ from: request.root, to: request.module });
  return relative.relation === "within-root"
    ? `./${relative.path.replaceAll("\\", "/")}`
    : request.module;
};

const answersCheck = (request: {
  readonly answer: AnsweredFile;
  readonly binding: CheckBinding;
}) => {
  const { answer, binding } = request;
  const names = mapTextToCheckNames({ text: binding.address });
  return (
    compareRuleSets({ left: answer.ruleSet, right: binding.ruleSet }) === "same" &&
    names?.symptom === answer.symptom &&
    (answer.check === undefined || names.check === answer.check)
  );
};

const createOverride = (request: {
  readonly file: string;
  readonly answers: readonly AnsweredFile[];
  readonly rules: readonly ProjectionRule[];
}): OxlintProjectionConfig["overrides"] => {
  const rules = request.rules
    .filter(({ binding }) => request.answers.some((answer) => answersCheck({ binding, answer })))
    .map(({ rule }) => [rule.id, "off"] as const);
  return rules.length === 0
    ? []
    : [
        {
          files: [`./${request.file.replace(/[?*\[\]{}!]/gu, "\\$&")}`],
          rules: Object.fromEntries(rules),
        },
      ];
};

const createEnabledRule = (request: {
  readonly rule: Pick<SelectedOxlintRule, "options">;
}): ConfigRule => ["error", ...request.rule.options];

const createScopedOverrides = (request: {
  readonly rules: readonly ProjectionRule[];
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly OxlintOverride[] =>
  [...Map.groupBy(request.rules, ({ binding }) => binding.scope)]
    .flatMap(([scope, rules]) => {
      if (scope === undefined) return [];
      const patterns = createScopePatterns({
        scope,
        testFiles: request.testFiles,
        sliceDirectory: request.sliceDirectory,
      });
      if (patterns.reach === "nothing") return [];
      return [
        {
          scope,
          override: {
            files: patterns.files,
            excludeFiles: patterns.ignores,
            rules: Object.fromEntries(
              rules.map(({ rule }) => [rule.id, createEnabledRule({ rule })]),
            ),
          },
        },
      ];
    })
    .toSorted((left, right) => CHECK_SCOPES.indexOf(left.scope) - CHECK_SCOPES.indexOf(right.scope))
    .map(({ override }) => override);

const createFolderOverrides = (request: {
  readonly rules: readonly ProjectionRule[];
  readonly sliceDirectory: RepoPath | undefined;
}): readonly OxlintOverride[] =>
  [
    ...Map.groupBy(
      request.rules.flatMap(({ rule }) =>
        (rule.folderOptions ?? []).map(({ folder, options }) => ({ folder, id: rule.id, options })),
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
            {
              files,
              rules: Object.fromEntries(
                entries.map((entry) => [entry.id, createEnabledRule({ rule: entry })]),
              ),
            },
          ];
    });

const createFilteredOverrides = (request: {
  readonly rules: readonly ProjectionRule[];
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly OxlintOverride[] => {
  const filtered = request.rules.filter(({ rule }) => rule.leavesOut !== undefined);
  return filtered.length === 0
    ? []
    : [
        {
          files: createTestPatterns(request),
          rules: Object.fromEntries(filtered.map(({ rule }) => [rule.id, "off"] as const)),
        },
      ];
};

const createUnjudgedOverrides = (request: {
  readonly rules: readonly ProjectionRule[];
  readonly scope: ProjectionScope;
  readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig>;
  readonly generated: readonly GeneratedFiles[];
}): readonly OxlintOverride[] => {
  const { directory, files, unchecked } = request.scope;
  const { tsconfigs } = request;
  const mapPairToTypeReach = createTypeReach(request);
  const unjudged = request.rules
    .filter(({ rule }) => rule.kind === "typed")
    .map((entry) => {
      const strict = mapRuleToStrictness(entry.rule.id);
      const loose = new Set(
        strict.length === 0
          ? []
          : listLooselyTyped({ rules: [entry.rule.id], tsconfigs }).flatMap((group) => group.files),
      );
      const { judged = [], excluded = [] } = Object.groupBy(files, (file) =>
        mapPairToTypeReach({ entry, file }) === "generated" ||
        (strict.length > 0 && (!tsconfigs.has(file) || loose.has(file)))
          ? "excluded"
          : "judged",
      );
      const patterns = createUnjudgedPatterns({
        directory,
        judged,
        unjudged: [...unchecked, ...excluded],
      });
      return { id: entry.rule.id, patterns };
    })
    .filter(({ patterns }) => patterns.length > 0);
  return [...Map.groupBy(unjudged, ({ patterns }) => patterns.join("\n")).values()].flatMap(
    (rules) =>
      rules.slice(0, 1).map(({ patterns }) => ({
        files: patterns,
        rules: Object.fromEntries(rules.map(({ id }) => [id, "off"] as const)),
      })),
  );
};

export const createOxlintProjection = (request: {
  readonly path: PathPort;
  readonly root: string;
  readonly installRoot: string;
  readonly scope: ProjectionScope;
  readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig>;
  readonly rules: readonly ProjectionRule[];
  readonly answers: readonly AnsweredFile[];
  readonly testFiles: TestFiles;
  readonly generated: readonly GeneratedFiles[];
}): { readonly file: ProjectedFile; readonly config: OxlintProjectionConfig } => {
  const { scope } = request;
  const root = request.path.join({ segments: [request.root, scope.directory ?? ""] });
  const sortedRules = request.rules.toSorted((left, right) =>
    compareCodeUnits({ left: left.rule.id, right: right.rule.id }),
  );
  const selected = sortedRules.map(({ rule }) => rule);
  const plugins = new Map(
    selected.flatMap((rule) =>
      rule.kind === "plugin" ? [[rule.namespace, rule.module] as const] : [],
    ),
  );
  const files = new Set(scope.files);
  const answers = Map.groupBy(
    request.answers.filter(({ file }) => files.has(file)),
    ({ file }) => file,
  );
  const config: OxlintProjectionConfig = {
    ...(mapRulesToTypeNeed(selected) === "needs-types" ? { options: { typeAware: true } } : {}),
    jsPlugins: [...plugins].map(([name, module]) => ({
      name,
      specifier: pluginSpecifier({ ...request, root, module }),
    })),
    overrides: [
      {
        files: [SOURCE_FILES],
        rules: Object.fromEntries(
          sortedRules.map((entry) => [
            entry.rule.id,
            entry.binding.scope === undefined ? createEnabledRule(entry) : "off",
          ]),
        ),
      },
      ...createScopedOverrides({
        rules: sortedRules,
        testFiles: request.testFiles,
        sliceDirectory: scope.directory,
      }),
      ...createFolderOverrides({ rules: sortedRules, sliceDirectory: scope.directory }),
      ...createFilteredOverrides({
        rules: sortedRules,
        testFiles: request.testFiles,
        sliceDirectory: scope.directory,
      }),
      ...createUnjudgedOverrides({ ...request, rules: sortedRules }),
      ...[...answers.keys()].toSorted().flatMap((file) =>
        createOverride({
          file: createScopeFileName({ directory: scope.directory, file }),
          answers: answers.get(file) ?? [],
          rules: request.rules,
        }),
      ),
    ],
  };
  return {
    file: { kind: "write", file: scope.file, text: `${JSON.stringify(config, null, 2)}\n` },
    config,
  };
};
