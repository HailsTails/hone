import { assert, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { filterFileWideExceptions } from "./file-wide-exceptions.ts";

it("keeps only the inline disables that reach to the end of the file", () => {
  const order = createRepoPath("src/order.ts");
  assert(order.outcome === "ok");
  const fileWide = {
    kind: "inline-disable",
    check: "claimed-type#unlisted-cast-site",
    file: order.value,
    line: 1,
    text: "// @ts-nocheck",
    reach: "one-check",
    extent: "to-end-of-file",
  } as const;
  const exceptions = [
    fileWide,
    { ...fileWide, line: 4, text: "// @ts-expect-error", extent: "lines" },
    { kind: "ignore", check: "claimed-type#unlisted-cast-site", file: order.value },
    {
      kind: "inline-rule-config",
      check: "claimed-type#unlisted-cast-site",
      file: order.value,
      line: 2,
      text: "/* eslint rule: off */",
    },
  ] as const;

  const kept = filterFileWideExceptions(exceptions);

  expect(kept).toEqual([fileWide]);
});
