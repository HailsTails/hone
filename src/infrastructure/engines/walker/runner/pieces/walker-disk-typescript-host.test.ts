import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { mapWalkerDiskToTypeScriptHost } from "./walker-disk-typescript-host.ts";
import { textsDisk } from "./walker-disk.ts";

describe("mapWalkerDiskToTypeScriptHost", () => {
  it("answers TypeScript's questions about files, folders and text from the disk, and lists no folder", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const host = mapWalkerDiskToTypeScriptHost({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({ root: "/repository", texts: { "src/tsconfig.json": "{}" } }),
    });

    const answers = {
      file: host.fileExists("/repository/src/tsconfig.json"),
      missingFile: host.fileExists("/repository/src/absent.json"),
      folder: host.directoryExists("/repository/src"),
      text: host.readFile("/repository/src/tsconfig.json"),
      missingText: host.readFile("/repository/src/absent.json"),
      listed: host.readDirectory("/repository", [".json"], [], ["**/*"]),
      current: host.getCurrentDirectory(),
    };

    expect(answers).toEqual({
      file: true,
      missingFile: false,
      folder: true,
      text: "{}",
      missingText: undefined,
      listed: [],
      current: "/repository",
    });
  });
});
