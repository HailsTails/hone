import { assert, expect, it } from "vitest";

import { createChangedPaths } from "./changed-paths.ts";
import { createCommit } from "./commit.ts";
import type { RenamedPaths } from "./renamed-path.ts";
import { repoPathOf } from "./repo-path-of.ts";
import type { TouchedSet } from "./touched-set.ts";

const ORDER = repoPathOf("src/order.ts");
const RECEIPT = repoPathOf("src/receipt.ts");
const LEDGER = repoPathOf("src/ledger.ts");
const INVOICE = repoPathOf("src/invoice.ts");

it("adds both paths of a pure move the touched set leaves out", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");

  const touched: TouchedSet = {
    measured: "pinned-ancestor",
    paths: new Set([ORDER]),
    landingRevision: landingRevisionCommit.value,
  };
  const renamed: RenamedPaths = new Map([[RECEIPT, { basePath: LEDGER, content: "unchanged" }]]);

  const changed = createChangedPaths({ touched, renamed });

  expect(changed).toEqual(new Set([ORDER, RECEIPT, LEDGER]));
});

it("adds the base path of an edited move beside its touched head path", () => {
  const touched: TouchedSet = { measured: "yes", paths: new Set([RECEIPT]) };
  const renamed: RenamedPaths = new Map([[RECEIPT, { basePath: LEDGER, content: "edited" }]]);

  const changed = createChangedPaths({ touched, renamed });

  expect(changed).toEqual(new Set([RECEIPT, LEDGER]));
});

it("keeps a deleted file's path from the touched set", () => {
  const touched: TouchedSet = { measured: "yes", paths: new Set([INVOICE]) };

  const changed = createChangedPaths({ touched, renamed: new Map() });

  expect(changed).toEqual(new Set([INVOICE]));
});

it("holds no paths when the change was not measured or is judged elsewhere or by a later change", () => {
  const renamed: RenamedPaths = new Map([[RECEIPT, { basePath: LEDGER, content: "edited" }]]);

  const unmeasured = createChangedPaths({
    touched: { measured: "no", base: { state: "not-given" } },
    renamed,
  });
  const elsewhere = createChangedPaths({ touched: { measured: "elsewhere" }, renamed });
  const laterChange = createChangedPaths({
    touched: { measured: "later-change" },
    renamed,
  });

  expect([unmeasured, elsewhere, laterChange]).toEqual([new Set(), new Set(), new Set()]);
});
