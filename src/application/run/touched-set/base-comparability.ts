import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { TouchedSet } from "../../../domain/repository/touched-set.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { baseRevisionAvailabilityOf } from "./touched-set.ts";

export type BaseComparability =
  | { readonly comparable: "yes" }
  | {
      readonly comparable: "no";
      readonly touched: Extract<TouchedSet, { readonly measured: "no" | "later-change" }>;
    };

export const readBaseComparability = (request: {
  readonly repoRoot: AbsolutePath;
  readonly baseRevision: string | undefined;
  readonly git: Pick<GitPort, "textInBase">;
}): BaseComparability => {
  const { baseRevision } = request;
  if (baseRevision === undefined) {
    return { comparable: "no", touched: { measured: "no", base: { state: "not-given" } } };
  }
  const settings = request.git.textInBase({
    repoRoot: request.repoRoot,
    baseRevision,
    file: repoPathOf(SETTINGS_FILE_NAME),
  });
  if (settings.outcome === "failed") {
    return {
      comparable: "no",
      touched: {
        measured: "no",
        base: baseRevisionAvailabilityOf({ revision: baseRevision, failure: settings.error }),
      },
    };
  }
  return settings.value.presence === "present-in-base"
    ? { comparable: "yes" }
    : { comparable: "no", touched: { measured: "later-change" } };
};
