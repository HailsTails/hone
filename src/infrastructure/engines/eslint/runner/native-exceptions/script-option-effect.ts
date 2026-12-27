import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { ConfigFileSearch } from "../eslint-port/config-reading.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";
import type { ConfiguredFile } from "./checks-queried-files.ts";
import {
  type NotPlainReason,
  repoPathResolved,
  type ScriptOption,
} from "./package-script-scanner.ts";

export type OptionVerdict =
  | { readonly kind: "weakens" }
  | { readonly kind: "weakens-nothing" }
  | { readonly kind: "not-plain"; readonly reason: NotPlainReason };

export type ScriptOptionJudge = (request: {
  readonly option: Pick<ScriptOption, "location" | "effect" | "settlement" | "command">;
}) => Promise<Result<OptionVerdict, RunnerFailure>>;

type JudgedFile = Pick<ConfiguredFile, "file" | "configFile">;

type JudgeContext = {
  readonly eslint: Pick<EslintPort, "ignoredByPatterns">;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly checked: readonly JudgedFile[];
};

const WEAKENS: Result<OptionVerdict, RunnerFailure> = { outcome: "ok", value: { kind: "weakens" } };

const WEAKENS_NOTHING: Result<OptionVerdict, RunnerFailure> = {
  outcome: "ok",
  value: { kind: "weakens-nothing" },
};

const folderSegmentsOf = (request: { readonly location: RepoPath }): readonly string[] =>
  request.location.split("/").slice(0, -1);

const listCheckedWithin = (request: {
  readonly checked: readonly JudgedFile[];
  readonly folderSegments: readonly string[];
}): readonly JudgedFile[] => {
  const folder = request.folderSegments.join("/");
  return request.checked.filter(({ file }) => folder === "" || file.startsWith(`${folder}/`));
};

const mapSearchToConfigMatch = (request: {
  readonly search: ConfigFileSearch;
  readonly config: RepoPath;
  readonly context: JudgeContext;
}): "same-config" | "other-config" => {
  if (request.search.kind !== "found") return "other-config";
  const location = request.context.path.relative({
    from: request.context.repoRoot,
    to: request.search.path,
  });
  return location.relation === "within-root" && location.path === request.config
    ? "same-config"
    : "other-config";
};

const mapNamedConfigToVerdict = (request: {
  readonly context: JudgeContext;
  readonly location: RepoPath;
  readonly config: string;
}): Result<OptionVerdict, RunnerFailure> => {
  const folderSegments = folderSegmentsOf(request);
  const config = repoPathResolved({ baseSegments: folderSegments, path: request.config });
  if (config.outcome === "failed") return WEAKENS;
  const files = listCheckedWithin({ checked: request.context.checked, folderSegments });
  if (files.length === 0) return WEAKENS;
  return files.every(
    ({ configFile }) =>
      mapSearchToConfigMatch({
        search: configFile,
        config: config.value,
        context: request.context,
      }) === "same-config",
  )
    ? WEAKENS_NOTHING
    : WEAKENS;
};

const readIgnorePatternVerdict = (request: {
  readonly context: JudgeContext;
  readonly location: RepoPath;
  readonly pattern: string;
}): Promise<Result<OptionVerdict, RunnerFailure>> => {
  const folderSegments = folderSegmentsOf(request);
  const files = listCheckedWithin({ checked: request.context.checked, folderSegments });
  if (files.length === 0) return Promise.resolve(WEAKENS);
  const cwd = request.context.path.resolve({
    path: request.context.path.join({ segments: [request.context.repoRoot, ...folderSegments] }),
  });
  if (cwd.outcome === "failed") return Promise.resolve(WEAKENS);
  return request.context.eslint
    .ignoredByPatterns({
      cwd: cwd.value,
      patterns: [request.pattern],
      paths: files.map(({ file }) => file.split("/").slice(folderSegments.length).join("/")),
    })
    .then((states) => {
      if (states.outcome === "failed") return states;
      return states.value.includes("ignored") ? WEAKENS : WEAKENS_NOTHING;
    });
};

export const createScriptOptionJudge =
  (context: JudgeContext): ScriptOptionJudge =>
  ({ option }) => {
    if (option.effect.kind === "weakens" || option.settlement.kind === "unresolved")
      return Promise.resolve(WEAKENS);
    if (option.settlement.kind === "not-plain") {
      return Promise.resolve({
        outcome: "ok",
        value: { kind: "not-plain", reason: option.settlement.reason },
      });
    }
    switch (option.effect.kind) {
      case "names-config":
        return Promise.resolve(
          mapNamedConfigToVerdict({
            context,
            location: option.location,
            config: option.effect.config,
          }),
        );
      case "ignores-pattern":
        return readIgnorePatternVerdict({
          context,
          location: option.location,
          pattern: option.effect.pattern,
        });
    }
  };
