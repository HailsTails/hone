import { assert, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { readOwnPackages } from "./own-packages.ts";
import { textsDisk } from "./pieces/walker-disk.ts";

it("lists each tracked manifest that names its package, and leaves out the others", () => {
  const files = everyOk({
    entries: [
      "packages/orders/package.json",
      "packages/unnamed/package.json",
      "packages/broken/package.json",
      "packages/orders/src/index.ts",
    ] as const,
    resolve: createRepoPath,
  });
  assert(files.outcome === "ok");
  const [orders] = files.value;
  assert.isDefined(orders);
  const disk = textsDisk({
    root: "/repo",
    texts: {
      "packages/orders/package.json": '{ "name": "@acme/orders" }',
      "packages/unnamed/package.json": '{ "private": true }',
      "packages/broken/package.json": "{ name",
      "packages/orders/src/index.ts": "export const orders = 1;\n",
    },
  });

  const ownPackages = readOwnPackages({ disk, files: files.value });

  expect(ownPackages).toEqual([{ name: "@acme/orders", manifest: orders }]);
});
