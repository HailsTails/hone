import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { mapCaseToVendoredChanges } from "./case-vendored-changes.ts";

describe("mapCaseToVendoredChanges", () => {
  it("takes the case's file as the one changed path, and each folder's version against the one at the base", () => {
    const paths = {
      kept: "vendor/acme",
      changed: "vendor/acme/client.ts",
      bumped: "vendor/payments",
    };
    assert(areRepoPaths(paths));
    const kept = { folder: paths.kept, outsideParty: "acme", version: "2.1.0" };
    const bumped = { folder: paths.bumped, outsideParty: "payments", version: "4.0.0" };

    const changes = mapCaseToVendoredChanges({
      fileName: paths.changed,
      vendored: [
        { ...kept, versionAtBase: "2.1.0" },
        { ...bumped, versionAtBase: "3.9.0" },
      ],
    });

    expect(changes).toEqual({
      measured: "yes",
      folders: [
        { ...kept, since: "same-version", files: [paths.changed] },
        { ...bumped, since: "new-version", files: [] },
      ],
    });
  });

  it("has no base for a case that declares no vendored folder", () => {
    const paths = { changed: "vendor/acme/client.ts" };
    assert(areRepoPaths(paths));

    const changes = mapCaseToVendoredChanges({ fileName: paths.changed });

    expect(changes).toEqual({ measured: "no", base: { state: "not-given" } });
  });
});
