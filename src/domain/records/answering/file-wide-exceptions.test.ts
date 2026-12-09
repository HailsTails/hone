import { expect, it } from "vitest";

import { repoPathOf } from "../../repository/repo-path-of.ts";
import { filterFileWideExceptions } from "./file-wide-exceptions.ts";

it("keeps only the inline disables that reach to the end of the file", () => {
  const order = repoPathOf("src/order.ts");
  const fileWide = {
    kind: "inline-disable",
    check: "claimed-type#unlisted-cast-site",
    file: order,
    line: 1,
    text: "// @ts-nocheck",
    reach: "one-check",
    extent: "to-end-of-file",
  } as const;
  const exceptions = [
    fileWide,
    { ...fileWide, line: 4, text: "// @ts-expect-error", extent: "lines" },
    { kind: "ignore", check: "claimed-type#unlisted-cast-site", file: order },
    {
      kind: "inline-rule-config",
      check: "claimed-type#unlisted-cast-site",
      file: order,
      line: 2,
      text: "/* eslint rule: off */",
    },
  ] as const;

  const kept = filterFileWideExceptions(exceptions);

  expect(kept).toEqual([fileWide]);
});
