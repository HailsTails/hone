import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { mapProjectReferencesToConfigReferences } from "./config-references.ts";
import { textsDisk } from "./walker-disk.ts";

describe("mapProjectReferencesToConfigReferences", () => {
  it("names a reference in the repository by its file, a folder reaching its tsconfig.json", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");

    const references = mapProjectReferencesToConfigReferences({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({
        root: "/repository",
        texts: { "tsconfig.app.json": "{}", "packages/a/tsconfig.json": "{}" },
      }),
      references: [{ path: "/repository/tsconfig.app.json" }, { path: "/repository/packages/a" }],
    });

    expect(references).toEqual([
      { kind: "repository", file: "tsconfig.app.json" },
      { kind: "repository", file: "packages/a/tsconfig.json" },
    ]);
  });

  it("tells a missing config and one outside the repository", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const work = textsDisk({ root: "/work", texts: { "shared/tsconfig.json": "{}" } });

    const references = mapProjectReferencesToConfigReferences({
      syntaxApi: loaded.value.syntaxApi,
      disk: { ...work, root: "/work/repository" },
      references: [
        { path: "/work/repository/tsconfig.node.json" },
        { path: "/work/shared/tsconfig.json" },
      ],
    });

    expect(references).toEqual([
      { kind: "missing", path: "tsconfig.node.json" },
      { kind: "outside" },
    ]);
  });
});
