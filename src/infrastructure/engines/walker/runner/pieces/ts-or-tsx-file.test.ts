import { expect, it } from "vitest";

import { TS_OR_TSX_EXTENSION } from "./ts-or-tsx-file.ts";

it.each([
  { file: "src/order.ts", extension: ".ts" },
  { file: "src/order.test.tsx", extension: ".tsx" },
])("matches the extension $extension at the end of $file", ({ file, extension }) => {
  const match = TS_OR_TSX_EXTENSION.exec(file);

  expect(match).toEqual(expect.arrayContaining([extension]));
});

it.each(["src/order.mts", "src/order.cts", "src/order.js", "src/order.ts.snap", "src/order-ts"])(
  "finds no .ts or .tsx extension at the end of %s",
  (file) => {
    const found = TS_OR_TSX_EXTENSION.test(file);

    expect(found).toBe(false);
  },
);
