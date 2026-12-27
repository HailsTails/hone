import { describe, expect, it } from "vitest";

import { escapedGlobPath } from "./escaped-glob-path.ts";

describe("escapedGlobPath", () => {
  it("backslash-escapes each of \\ * ? [ ] { } ( ) ! + @ # so the path matches only itself", () => {
    const path = escapedGlobPath({ path: String.raw`a\b*c?d[e]f{g}h(i)j!k+l@m#n.ts` });

    expect(path).toBe(String.raw`a\\b\*c\?d\[e\]f\{g\}h\(i\)j\!k\+l\@m\#n.ts`);
  });

  it("escapes the brackets of route/[id].ts", () => {
    const path = escapedGlobPath({ path: "route/[id].ts" });

    expect(path).toBe(String.raw`route/\[id\].ts`);
  });
});
