import { describe, expect, it } from "vitest";

import type { BaseRefusal } from "../../../domain/repository/base-refusal.ts";
import { mapBaseRefusalToFields } from "./base-refusal-fields.ts";

describe("mapBaseRefusalToFields", () => {
  it.each<{
    readonly name: string;
    readonly failure: BaseRefusal;
    readonly fields: readonly string[];
  }>([
    {
      name: "a target that is not a commit in the clone",
      failure: { kind: "target-unreadable", target: "refs/remotes/origin/HEAD" },
      fields: [
        "target-unreadable",
        "refs/remotes/origin/HEAD",
        "is not a commit in this clone; fetch it, and for a remote's default branch run git remote set-head <remote> --auto",
      ],
    },
    {
      name: "a target with no merge base with HEAD",
      failure: { kind: "target-without-merge-base", target: "refs/remotes/origin/HEAD" },
      fields: [
        "target-without-merge-base",
        "refs/remotes/origin/HEAD",
        "shares no history with HEAD in this clone; in a shallow clone, run git fetch --unshallow <remote>",
      ],
    },
    {
      name: "a landing commit outside HEAD's history",
      failure: {
        kind: "landing-outside-history",
        revision: "1234567890abcdef1234567890abcdef12345678",
      },
      fields: [
        "landing-outside-history",
        "1234567890abcdef1234567890abcdef12345678",
        "is not in HEAD's history, so no-new-findings cannot hold debt to its count there; give --base-revision the commit this change lands on",
      ],
    },
  ])("names $name", ({ failure, fields }) => {
    const mapped = mapBaseRefusalToFields({ failure });

    expect(mapped).toEqual(fields);
  });
});
