import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createIncludeProjectionInstructions } from "./include-projection-instructions.ts";

describe("createIncludeProjectionInstructions", () => {
  it("names the rules and files of the override after the projection and the config that loads it, then says where to extend it", () => {
    const file = createRepoPath("packages/web/hone.oxlint.json");
    assert(file.outcome === "ok");
    const config = createRepoPath("packages/web/.oxlintrc.json");
    assert(config.outcome === "ok");

    const instructions = createIncludeProjectionInstructions({
      file: file.value,
      overriding: {
        config: config.value,
        override: { files: ["src/wide.ts"], rules: ["max-params", "no-console"] },
      },
    });

    expect(instructions).toBe(
      "an override loaded by packages/web/.oxlintrc.json sets max-params, no-console for src/wide.ts after the projection; extend ./hone.oxlint.json from the Oxlint configuration in packages/web, after any configuration that changes the selected rules",
    );
  });

  it("says only where to extend the projection when no override after it is known", () => {
    const file = createRepoPath("hone.oxlint.json");
    assert(file.outcome === "ok");

    const instructions = createIncludeProjectionInstructions({
      file: file.value,
      overriding: undefined,
    });

    expect(instructions).toBe(
      "extend ./hone.oxlint.json from the Oxlint configuration for the files under check, after any configuration that changes the selected rules",
    );
  });
});
