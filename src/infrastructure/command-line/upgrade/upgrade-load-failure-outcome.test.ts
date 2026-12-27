import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "../installation/package-link.ts";
import { mapUpgradeLoadFailureToOutcome } from "./upgrade-load-failure-outcome.ts";

describe("mapUpgradeLoadFailureToOutcome", () => {
  it("exits 2 with the load failure, its paths shown from the repository root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

    const outcome = mapUpgradeLoadFailureToOutcome({
      failure: {
        kind: "records-in-both-layouts",
        path: "/repo/discipline-exceptions.json",
        folder: "/repo/discipline-exceptions",
      },
      shown: { path, repoRoot: repoRoot.value, link: UNLINKED },
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^load failure: records-in-both-layouts discipline-exceptions\.json discipline-exceptions: [^\n]+\n$/u,
      ),
    });
  });
});
