import { describe, expect, it } from "vitest";

import { DOC_PAGES } from "../../../domain/report/doc-page.ts";
import { mapToolchainRepairToText } from "./toolchain-repair-text.ts";

describe("mapToolchainRepairToText", () => {
  it("names the page that shows how TypeScript 6 runs beside 7", () => {
    const text = mapToolchainRepairToText({ repair: { repair: "run-typescript-6-beside-7" } });

    expect(text).toContain(DOC_PAGES.typeScriptSeven);
  });

  it("names the package an incomplete install lacks", () => {
    const text = mapToolchainRepairToText({
      repair: { repair: "complete-the-install", packageName: "typescript" },
    });

    expect(text).toMatch(/\btypescript\b/u);
  });

  it("words every repair apart from each other", () => {
    const beside7 = mapToolchainRepairToText({ repair: { repair: "run-typescript-6-beside-7" } });
    const complete = mapToolchainRepairToText({
      repair: { repair: "complete-the-install", packageName: "typescript" },
    });
    const add = mapToolchainRepairToText({ repair: { repair: "add-a-supported-version" } });
    const addEach = mapToolchainRepairToText({
      repair: { repair: "add-a-supported-version-of-each" },
    });
    const reinstall = mapToolchainRepairToText({
      repair: { repair: "reinstall-the-dependencies" },
    });

    const texts = [beside7, complete, add, addEach, reinstall];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
  });
});
