import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { Commit } from "./commit-types.ts";
import type { RenamedPaths } from "./renamed-path.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type TouchedSet =
  | { readonly measured: "yes"; readonly paths: ReadonlySet<RepoPath> }
  | {
      readonly measured: "pinned-ancestor";
      readonly paths: ReadonlySet<RepoPath>;
      readonly landingRevision: Commit;
    }
  | { readonly measured: "no"; readonly base: BaseRevisionAvailability }
  | { readonly measured: "elsewhere" }
  | { readonly measured: "later-change" };

export type BaseJudgement = "in-this-run" | "left-to-another-run" | "left-to-a-later-change";

export const baseJudgementOf = (request: { readonly touched: TouchedSet }): BaseJudgement => {
  switch (request.touched.measured) {
    case "yes":
    case "pinned-ancestor":
    case "no":
      return "in-this-run";
    case "elsewhere":
      return "left-to-another-run";
    case "later-change":
      return "left-to-a-later-change";
  }
};

export const withoutPureMoves = (request: {
  readonly touched: TouchedSet;
  readonly renamed: RenamedPaths;
}): TouchedSet =>
  request.touched.measured === "no" ||
  request.touched.measured === "elsewhere" ||
  request.touched.measured === "later-change"
    ? request.touched
    : {
        ...request.touched,
        paths: new Set(
          [...request.touched.paths].filter(
            (path) => request.renamed.get(path)?.content !== "unchanged",
          ),
        ),
      };
