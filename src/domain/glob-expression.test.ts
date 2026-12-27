import { describe, expect, it } from "vitest";

import { createGlobExpression } from "./glob-expression.ts";

describe("createGlobExpression", () => {
  it.each([
    { glob: "packages/*", path: "packages/orders", matches: true },
    { glob: "packages/*", path: "packages/orders/src", matches: false },
    { glob: "apps/**/package.json", path: "apps/web/admin/package.json", matches: true },
    { glob: "src/v?.ts", path: "src/v1.ts", matches: true },
    { glob: "src/generated", path: "src/generated/client.ts", matches: true },
    { glob: "src/generated", path: "src/generated-old/client.ts", matches: false },
  ])("tells whether $glob holds $path", ({ glob, path, matches }) => {
    const expression = createGlobExpression(glob);

    const held = expression.test(path);

    expect(held).toBe(matches);
  });
});
