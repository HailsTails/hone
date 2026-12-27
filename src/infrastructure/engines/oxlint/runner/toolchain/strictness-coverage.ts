import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { StrictnessOptions } from "../../../../../domain/runner/strictness.ts";
import type { CoveringTsconfig } from "../../../protocol/toolchain/tsconfig-coverage.ts";
import { mapRuleToStrictness } from "../rule-strictness.ts";

export type LooselyTyped = {
  readonly rule: string;
  readonly tsconfig: RepoPath;
  readonly options: StrictnessOptions;
  readonly files: readonly RepoPath[];
};

export const listLooselyTyped = (request: {
  readonly rules: readonly string[];
  readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig>;
}): readonly LooselyTyped[] =>
  request.rules.flatMap((rule) => {
    const needed = mapRuleToStrictness(rule);
    const covered = Map.groupBy(request.tsconfigs, ([, tsconfig]) => tsconfig.file);
    return [...covered].flatMap(([tsconfig, entries]): readonly LooselyTyped[] => {
      const optionsOff = entries.slice(0, 1).flatMap(([, config]) => config.optionsOff);
      const [first, ...others] = needed.filter((option) => optionsOff.includes(option));
      return first === undefined
        ? []
        : [{ rule, tsconfig, options: [first, ...others], files: entries.map(([file]) => file) }];
    });
  });
