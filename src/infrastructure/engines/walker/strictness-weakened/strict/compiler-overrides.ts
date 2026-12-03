import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import { editionReaches } from "../../../../../domain/rule-set/edition-reach.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import {
  createDefaultJsoncParsePort,
  type JsoncParsePort,
} from "../../../../content-files/jsonc-parse.ts";
import { folderScope } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type {
  CompilerOptionsResolution,
  CompilerOptionsResolutionOf,
  OptionSettings,
  ResolvedConfig,
  StrictOption,
} from "./compiler-options-resolution.ts";
import { typeScriptCompilerOptionsOf } from "./typescript-compiler-options.ts";

const RESOLVING_EDITION: Edition = editionOf("2");

const REFERENCING_EDITION: Edition = editionOf("3");

const IMPLIED_BY_STRICT: readonly StrictOption[] = ["useUnknownInCatchVariables"];

const FILE_ANCHOR = { line: 1, column: 0 } as const;

const STRICT_FLAGS: readonly { readonly check: CheckAddressText; readonly option: StrictOption }[] =
  [
    { check: "strictness-weakened#strict", option: "strict" },
    {
      check: "strictness-weakened#no-unchecked-indexed-access",
      option: "noUncheckedIndexedAccess",
    },
    {
      check: "strictness-weakened#exact-optional-property-types",
      option: "exactOptionalPropertyTypes",
    },
    { check: "strictness-weakened#no-implicit-override", option: "noImplicitOverride" },
    {
      check: "strictness-weakened#no-fallthrough-cases-in-switch",
      option: "noFallthroughCasesInSwitch",
    },
    {
      check: "strictness-weakened#no-property-access-from-index-signature",
      option: "noPropertyAccessFromIndexSignature",
    },
    {
      check: "strictness-weakened#use-unknown-in-catch-variables",
      option: "useUnknownInCatchVariables",
    },
  ];

type SelectedFlag = {
  readonly address: CheckAddressText;
  readonly option: StrictOption;
  readonly judges: "own-options" | "resolved-options" | "referenced-configs";
};

type OwnOptions = readonly (readonly [string, unknown])[];

type ConfigFile = { readonly file: RepoPath; readonly options: OwnOptions };

type ConfigReach = {
  readonly rootsReaching: ReadonlyMap<RepoPath, RepoPath>;
  readonly unresolvedReferences: ReadonlyMap<RepoPath, readonly string[]>;
};

const configEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (request.file.split("/").at(-1) !== "tsconfig.json") return "excluded";
  if (folderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const mapEditionToJudging = (request: { readonly edition: Edition }): SelectedFlag["judges"] => {
  if (editionReaches({ edition: request.edition, introducedIn: REFERENCING_EDITION }) === "reached")
    return "referenced-configs";
  return editionReaches({ edition: request.edition, introducedIn: RESOLVING_EDITION }) === "reached"
    ? "resolved-options"
    : "own-options";
};

const selectedFlagsOf = (request: {
  readonly bindings: readonly CheckBinding[];
}): readonly SelectedFlag[] =>
  STRICT_FLAGS.flatMap((flag) =>
    request.bindings
      .filter((binding) => binding.address === flag.check)
      .map((binding) => ({
        address: binding.address,
        option: flag.option,
        judges: mapEditionToJudging({ edition: binding.edition }),
      })),
  );

const createConfigReach = (request: {
  readonly roots: readonly RepoPath[];
  readonly checked: ReadonlyMap<string, RepoPath>;
  readonly resolution: CompilerOptionsResolution;
}): ConfigReach => {
  const rootsReaching = new Map<RepoPath, RepoPath>();
  const unresolvedReferences = new Map<RepoPath, readonly string[]>();
  const explored = new Set<RepoPath>();
  const recordUnresolved = (unresolved: {
    readonly config: RepoPath;
    readonly detail: string;
  }): void => {
    unresolvedReferences.set(unresolved.config, [
      ...(unresolvedReferences.get(unresolved.config) ?? []),
      unresolved.detail,
    ]);
  };
  const explore = (walk: {
    readonly root: RepoPath;
    readonly config: RepoPath;
    readonly chain: readonly RepoPath[];
  }): void => {
    explored.add(walk.config);
    request.resolution.readReferences({ file: walk.config }).forEach((reference) => {
      if (reference.kind === "missing") {
        recordUnresolved({ config: walk.config, detail: `reference ${reference.path} is missing` });
        return;
      }
      const target = request.checked.get(reference.path);
      if (target === undefined) return;
      if (walk.chain.includes(target)) {
        recordUnresolved({
          config: walk.config,
          detail: `reference ${target} forms a cycle: ${[...walk.chain, target].join(", ")}`,
        });
        return;
      }
      if (explored.has(target)) return;
      if (configEligibility({ file: target }) === "excluded") rootsReaching.set(target, walk.root);
      explore({ root: walk.root, config: target, chain: [...walk.chain, target] });
    });
  };
  request.roots
    .filter((root) => !explored.has(root))
    .forEach((root) => explore({ root, config: root, chain: [root] }));
  return { rootsReaching, unresolvedReferences };
};

const unparseable = (request: {
  readonly file: RepoPath;
  readonly detail: string;
}): Result<never, PieceFailure> => ({
  outcome: "failed",
  error: { kind: "file-unparseable", file: request.file, detail: request.detail },
});

const ownOptionsOf = (request: {
  readonly file: RepoPath;
  readonly config: unknown;
}): Result<OwnOptions, PieceFailure> => {
  const config = request.config;
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return unparseable({ file: request.file, detail: "configuration root must be an object" });
  }
  if (!("compilerOptions" in config)) return { outcome: "ok", value: [] };
  const compilerOptions = config.compilerOptions;
  if (
    typeof compilerOptions !== "object" ||
    compilerOptions === null ||
    Array.isArray(compilerOptions)
  ) {
    return unparseable({ file: request.file, detail: "compilerOptions must be an object" });
  }
  return { outcome: "ok", value: Object.entries(compilerOptions) };
};

const ownEntryOf = (request: {
  readonly options: OwnOptions;
  readonly option: StrictOption;
}): readonly [string, unknown] | undefined =>
  request.options.find(([key]) => key === request.option);

const ownSettingsOf = (request: {
  readonly options: OwnOptions;
}): Pick<OptionSettings, "strict"> => {
  const strict = ownEntryOf({ options: request.options, option: "strict" })?.[1];
  if (strict === true) return { strict: "on" };
  return { strict: strict === false ? "off" : "unset" };
};

const turnsOff = (request: {
  readonly settings: Partial<OptionSettings>;
  readonly option: StrictOption;
}): "turns-off" | "leaves" => {
  const own = request.settings[request.option] ?? "unset";
  if (own === "off") return "turns-off";
  return own === "unset" &&
    IMPLIED_BY_STRICT.includes(request.option) &&
    request.settings.strict === "off"
    ? "turns-off"
    : "leaves";
};

const resolvedSnippet = (request: {
  readonly config: ConfigFile;
  readonly resolved: Extract<ResolvedConfig, { readonly kind: "resolved" }>;
  readonly option: StrictOption;
}): string | undefined => {
  const { option, resolved } = request;
  if (resolved.effective[option] === "on") return undefined;
  const thisFileTurnsOff = turnsOff({
    settings: ownSettingsOf({ options: request.config.options }),
    option,
  });
  const offBases = resolved.bases
    .filter((base) => turnsOff({ settings: base.settings, option }) === "turns-off")
    .map((base) => base.file);
  if (thisFileTurnsOff === "turns-off")
    return `compilerOptions.${option} = false, turned off in ${[request.config.file, ...offBases].join(", ")}`;
  if (offBases.length > 0)
    return `compilerOptions.${option} = false, inherited from ${offBases.join(", ")}`;
  if (resolved.bases.length === 0)
    return `compilerOptions.${option} unset, and this file extends no base`;
  return `compilerOptions.${option} unset here and in ${resolved.bases.map((base) => base.file).join(", ")}`;
};

const judgedSnippet = (request: {
  readonly config: ConfigFile;
  readonly resolved: ResolvedConfig;
  readonly option: StrictOption;
}): string | undefined => {
  switch (request.resolved.kind) {
    case "unresolved":
      return `compilerOptions.${request.option} unknown: ${request.resolved.detail}`;
    case "compiles-nothing":
      return undefined;
    case "resolved":
      return resolvedSnippet({
        config: request.config,
        resolved: request.resolved,
        option: request.option,
      });
  }
};

const presenceHit = (request: {
  readonly flag: SelectedFlag;
  readonly value: unknown;
}): PieceHit => ({
  check: request.flag.address,
  anchor: FILE_ANCHOR,
  snippet: `compilerOptions.${request.flag.option} = ${JSON.stringify(request.value)}`,
});

const resolutionNeed = (request: {
  readonly config: ConfigFile;
  readonly flags: readonly SelectedFlag[];
}): "needed" | "not-needed" =>
  request.flags.some(
    (flag) =>
      flag.judges !== "own-options" &&
      ownEntryOf({ options: request.config.options, option: flag.option }) === undefined,
  )
    ? "needed"
    : "not-needed";

const hitsOf = (request: {
  readonly config: ConfigFile;
  readonly flags: readonly SelectedFlag[];
  readonly resolution: CompilerOptionsResolution;
}): readonly PieceHit[] => {
  const resolved =
    resolutionNeed(request) === "needed"
      ? request.resolution.resolve({ file: request.config.file })
      : undefined;
  return request.flags.flatMap((flag) => {
    const own = ownEntryOf({ options: request.config.options, option: flag.option });
    if (own !== undefined) return [presenceHit({ flag, value: own[1] })];
    if (flag.judges === "own-options" || resolved === undefined) return [];
    const snippet = judgedSnippet({ config: request.config, resolved, option: flag.option });
    return snippet === undefined ? [] : [{ check: flag.address, anchor: FILE_ANCHOR, snippet }];
  });
};

const reachedHit = (request: {
  readonly hit: PieceHit;
  readonly root: RepoPath | undefined;
}): PieceHit =>
  request.root === undefined
    ? request.hit
    : { ...request.hit, snippet: `${request.hit.snippet}, referenced from ${request.root}` };

const unresolvedReferenceHits = (request: {
  readonly details: readonly string[];
  readonly flags: readonly SelectedFlag[];
}): readonly PieceHit[] =>
  request.flags.flatMap((flag) =>
    request.details.map((detail) => ({
      check: flag.address,
      anchor: FILE_ANCHOR,
      snippet: `compilerOptions.${flag.option} unknown: ${detail}`,
    })),
  );

const createReachForFlags = (request: {
  readonly flags: readonly SelectedFlag[];
  readonly files: readonly RepoPath[];
  readonly resolution: CompilerOptionsResolution;
}): ConfigReach => {
  if (!request.flags.some((flag) => flag.judges === "referenced-configs"))
    return { rootsReaching: new Map(), unresolvedReferences: new Map() };
  return createConfigReach({
    roots: request.files.filter((file) => configEligibility({ file }) === "eligible"),
    checked: new Map(request.files.map((file) => [file, file])),
    resolution: request.resolution,
  });
};

export const createCompilerOverridesCheck = (options: {
  readonly jsonc: JsoncParsePort<unknown>;
  readonly resolutionOf: CompilerOptionsResolutionOf;
}): WalkerPiece => ({
  prepare: ({ bindings, repository, syntaxApi }) => {
    const flags = selectedFlagsOf({ bindings });
    const resolution = options.resolutionOf({ syntaxApi, disk: repository.disk });
    const referencingFlags = flags.filter((flag) => flag.judges === "referenced-configs");
    const reach = createReachForFlags({ flags, files: repository.files, resolution });
    return {
      outcome: "ok",
      value: {
        prepareFile: ({ file, readText }) => {
          const root = reach.rootsReaching.get(file);
          if (configEligibility({ file }) === "excluded" && root === undefined)
            return { outcome: "ok", value: { kind: "skipped" } };
          const text = readText();
          if (text.outcome === "failed") return text;
          const parsed = options.jsonc.parse({ source: text.value });
          if (parsed.outcome === "failed")
            return unparseable({ file, detail: parsed.error.detail });
          const own = ownOptionsOf({ file, config: parsed.value });
          if (own.outcome === "failed") return own;
          const judged = hitsOf({
            config: { file, options: own.value },
            flags: root === undefined ? flags : referencingFlags,
            resolution,
          });
          const hits = [
            ...judged.map((hit) => reachedHit({ hit, root })),
            ...unresolvedReferenceHits({
              details: reach.unresolvedReferences.get(file) ?? [],
              flags: referencingFlags,
            }),
          ];
          return { outcome: "ok", value: { kind: "complete", hits } };
        },
        finish: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
});

export const check = createCompilerOverridesCheck({
  jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
  resolutionOf: typeScriptCompilerOptionsOf,
});
