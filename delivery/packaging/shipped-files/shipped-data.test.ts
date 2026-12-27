import { describe, expect, it } from "vitest";

import { type DataShipping, mapPathToDataShipping } from "./shipped-data.ts";

type ShippingRow = { readonly path: string; readonly shipping: DataShipping };

describe("mapPathToDataShipping", () => {
  it.each<ShippingRow>([
    { path: "rules/CD-14/discipline.json", shipping: "shipped" },
    {
      path: "src/infrastructure/upgrade/version-one-names/version-one-names.json",
      shipping: "shipped",
    },
    { path: "rules/typescript/symptoms/date-used-directly/clock-sources.md", shipping: "shipped" },
    {
      path: "rules/typescript/symptoms/date-used-directly/clock-sources.json",
      shipping: "shipped",
    },
    { path: "rules/principles/tests-are-ours.json", shipping: "shipped" },
    { path: "principles/tests-are-ours.json", shipping: "not-shipped" },
    { path: "rules/README.md", shipping: "shipped" },
    { path: "rules/CD-14/CHECKS.md", shipping: "shipped" },
    { path: "methods/lenses/naming.md", shipping: "shipped" },
    {
      path: "src/infrastructure/engines/eslint/claimed-type/non-null-assertions/README.md",
      shipping: "shipped",
    },
    {
      path: "src/infrastructure/content-files/rule-sets/check-examples/untyped-value/explicit-any.examples.json",
      shipping: "shipped",
    },
    {
      path: "src/infrastructure/engines/walker/exported-for-test/export-test-sibling/export-test-sibling.examples.json",
      shipping: "shipped",
    },
    { path: "rules/CD-14/nested/discipline.json", shipping: "not-shipped" },
    {
      path: "src/infrastructure/engines/walker/exported-for-test/export-test-sibling/nested/export-test-sibling.examples.json",
      shipping: "not-shipped",
    },
    { path: "rules/typescript/symptoms.json", shipping: "not-shipped" },
    {
      path: "src/infrastructure/upgrade/version-one-names/selection-file.json",
      shipping: "not-shipped",
    },
    { path: "rules/CD-14/symptoms.json", shipping: "not-shipped" },
    {
      path: "src/infrastructure/engines/typescript-compiler/claimed-type/piece.json",
      shipping: "not-shipped",
    },
    { path: "README.md", shipping: "not-shipped" },
  ])("$path is $shipping as data", ({ path, shipping }) => {
    const dataShipping = mapPathToDataShipping({ path });

    expect(dataShipping).toBe(shipping);
  });
});
