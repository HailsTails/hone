import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { createFolderGroups } from "../../../protocol/check-scope/folder-options.ts";
import type {
  ConfiguredOxlintResult,
  runConfiguredOxlint,
} from "../toolchain/configured-oxlint.ts";

type ConfiguredRequest = Parameters<typeof runConfiguredOxlint>[0];

type PlacedSource = ConfiguredRequest["sources"][number] & { readonly file: RepoPath };

export type FolderMeasurement<Source> = {
  readonly sources: readonly Source[];
  readonly observed: ConfiguredOxlintResult;
};

export const runOxlintByFolder = <Source extends PlacedSource>(
  request: Omit<ConfiguredRequest, "sources"> & {
    readonly configured: typeof runConfiguredOxlint;
    readonly sources: readonly Source[];
  },
): Result<FolderMeasurement<Source>, RunnerFailure> => {
  const { configured, ...shared } = request;
  const [first, ...rest] = createFolderGroups({ entries: shared.sources, rules: shared.rules }).map(
    ({ entries, rules }) => ({ ...shared, sources: entries, rules }),
  );
  const { sources } = first ?? shared;
  const observed = configured(first ?? shared);
  if (observed.outcome === "failed") return observed;
  return rest.reduce<Result<FolderMeasurement<Source>, RunnerFailure>>(
    (previous, group) => {
      if (previous.outcome === "failed" || previous.value.observed.state === "not-included") {
        return previous;
      }
      const next = configured(group);
      if (next.outcome === "failed") return next;
      const { sources: placed, observed: before } = previous.value;
      return {
        outcome: "ok",
        value: {
          sources: [...placed, ...group.sources],
          observed:
            next.value.state === "not-included"
              ? next.value
              : {
                  state: "included",
                  linted: [...before.linted, ...next.value.linted],
                  sites: [
                    ...before.sites,
                    ...next.value.sites.map((site) => ({
                      ...site,
                      index: site.index + placed.length,
                    })),
                  ],
                  disables: [...before.disables, ...next.value.disables],
                },
        },
      };
    },
    { outcome: "ok", value: { sources, observed: observed.value } },
  );
};
