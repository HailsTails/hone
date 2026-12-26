import { describe, expect, it } from "vitest";

import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultPackageManifestPort } from "./package-manifest-port.ts";

describe("createDefaultPackageManifestPort read through node", () => {
  it("locates an installed package's manifest at the same real path from the repository root and from a folder inside it", () => {
    const path = createDefaultPathPort({});
    const root = path.join({ segments: [import.meta.dirname, "..", "..", "..", ".."] });
    const manifests = createDefaultPackageManifestPort({ path });

    const fromRoot = manifests.read({ packageName: "zod", folder: root });
    const fromInside = manifests.read({
      packageName: "zod",
      folder: path.join({ segments: [root, "src"] }),
    });

    expect({ fromRoot, sameAsInside: fromInside }).toEqual({
      fromRoot: { outcome: "ok", value: expect.stringMatching(/[\\/]zod[\\/]package\.json$/) },
      sameAsInside: fromRoot,
    });
  });

  it("carries node's refusal when the package cannot be resolved from the folder", () => {
    const manifests = createDefaultPackageManifestPort({ path: createDefaultPathPort({}) });

    const located = manifests.read({
      packageName: "hone-absent-package",
      folder: "/",
    });

    expect(located).toEqual({
      outcome: "failed",
      error: {
        kind: "package-manifest-unresolved",
        detail: {
          kind: "parser-text",
          parser: "node",
          text: expect.stringContaining("hone-absent-package/package.json"),
        },
      },
    });
  });
});
