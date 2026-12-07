import { assert, expect, it } from "vitest";

import { createChangedPaths } from "./changed-paths.ts";
import { createCommit } from "./commit.ts";
import type { RenamedPaths } from "./renamed-path.ts";
import { createRepoPath } from "./repo-path.ts";
import type { TouchedSet } from "./touched-set.ts";

const ORDER = "src/order.ts";
const RECEIPT = "src/receipt.ts";
const LEDGER = "src/ledger.ts";
const INVOICE = "src/invoice.ts";

it("adds both paths of a pure move the touched set leaves out", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");

  const touched: TouchedSet = {
    measured: "pinned-ancestor",
    paths: new Set([order.value]),
    landingRevision: landingRevisionCommit.value,
  };
  const renamed: RenamedPaths = new Map([
    [receipt.value, { basePath: ledger.value, content: "unchanged" }],
  ]);

  const changed = createChangedPaths({ touched, renamed });

  expect(changed).toEqual(new Set([order.value, receipt.value, ledger.value]));
});

it("adds the base path of an edited move beside its touched head path", () => {
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");

  const touched: TouchedSet = { measured: "yes", paths: new Set([receipt.value]) };
  const renamed: RenamedPaths = new Map([
    [receipt.value, { basePath: ledger.value, content: "edited" }],
  ]);

  const changed = createChangedPaths({ touched, renamed });

  expect(changed).toEqual(new Set([receipt.value, ledger.value]));
});

it("keeps a deleted file's path from the touched set", () => {
  const invoice = createRepoPath(INVOICE);
  assert(invoice.outcome === "ok");

  const touched: TouchedSet = { measured: "yes", paths: new Set([invoice.value]) };

  const changed = createChangedPaths({ touched, renamed: new Map() });

  expect(changed).toEqual(new Set([invoice.value]));
});

it("holds no paths when the change was not measured or is judged elsewhere or by a later change", () => {
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");

  const renamed: RenamedPaths = new Map([
    [receipt.value, { basePath: ledger.value, content: "edited" }],
  ]);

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
