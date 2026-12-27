import { describe, expect, it, vi } from "vitest";

import { createFilledFileExpression, createGlobExpression } from "./glob-expression.ts";

describe("createGlobExpression", () => {
  it.each([
    { glob: "packages/*", path: "packages/orders", matches: true },
    { glob: "packages/*", path: "packages/orders/src", matches: false },
    { glob: "apps/**/package.json", path: "apps/web/admin/package.json", matches: true },
    { glob: "src/v?.ts", path: "src/v1.ts", matches: true },
    { glob: "src/generated", path: "src/generated/client.ts", matches: true },
    { glob: "src/generated", path: "src/generated-old/client.ts", matches: false },
    { glob: "src/generated/**", path: "src/generated/api/client.ts", matches: true },
    { glob: "src/generated/**/*.ts", path: "src/generated/client.ts", matches: true },
    { glob: "src/generated/**/*.ts", path: "src/generated/api/v1/client.ts", matches: true },
    { glob: "src/generated/*.ts", path: "src/generated/client.ts", matches: true },
    { glob: "src/generated/client?.ts", path: "src/generated/client2.ts", matches: true },
    { glob: "src/gen.d/client.ts", path: "src/gen.d/client.ts", matches: true },
    { glob: "src/generated", path: "src/generated/api/client.ts", matches: true },
    { glob: "src/generated/*.ts", path: "src/generated/api/client.ts", matches: false },
    { glob: "src/generated/client?.ts", path: "src/generated/client.ts", matches: false },
    { glob: "src/gen.d/client.ts", path: "src/genXd/client.ts", matches: false },
    { glob: "src/generated/**", path: "src/domain/order.ts", matches: false },
    { glob: "src/generated/*", path: "src/generated-old/client.ts", matches: false },
    { glob: "src/**/client.ts", path: "src/myclient.ts", matches: false },
    { glob: "src/generated?client.ts", path: "src/generated/client.ts", matches: false },
    { glob: "generated/**", path: "src/generated/x.ts", matches: false },
    { glob: "src/generated/*.ts", path: "src/generated/client.tsx", matches: false },
    { glob: "src/generated", path: "lib/src/generated/client.ts", matches: false },
    { glob: "src/generated/*", path: "src/generated/api/client.ts", matches: false },
    { glob: "src/generated/v?", path: "src/generated/v1/client.ts", matches: false },
  ])("tells whether $glob holds $path", ({ glob, path, matches }) => {
    const expression = createGlobExpression(glob);

    const held = expression.test(path);

    expect(held).toBe(matches);
  });
});

describe("createFilledFileExpression", () => {
  it.each([
    { glob: "$1", filled: "specs/7.md", path: "specs/7.md", matches: true },
    { glob: "$1", filled: "specs/7.md", path: "specs/7.md/notes.md", matches: false },
    { glob: "$1*", filled: "specs/7-", path: "specs/7-queue.md", matches: true },
    { glob: "$1/**", filled: "specs/7/", path: "specs/7/a/b.md", matches: true },
    { glob: "$1", filled: "specs/*.md", path: "specs/7.md", matches: false },
    { glob: "$1", filled: "specs/*.md", path: "specs/*.md", matches: true },
  ])(
    "tells whether $glob, its text filled in as $filled, holds the file $path",
    ({ glob, filled, path, matches }) => {
      const fillText = vi.fn<(text: string) => string>().mockReturnValue(filled);
      const expression = createFilledFileExpression({ glob, fillText });

      const held = expression.test(path);

      expect(held).toBe(matches);
    },
  );
});
