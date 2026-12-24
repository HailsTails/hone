import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { mapCommittedToCurrency } from "./projection-currency.ts";

describe("mapCommittedToCurrency", () => {
  it.each([
    {
      name: "the text Hone writes",
      committed: '{\n  "files": [\n    "a"\n  ]\n}\n',
      currency: "current",
    },
    { name: "the same content on one line", committed: '{ "files": ["a"] }', currency: "current" },
    { name: "Windows line ends", committed: '{\r\n  "files": ["a"]\r\n}\r\n', currency: "current" },
    { name: "other content", committed: '{ "files": ["b"] }', currency: "out-of-date" },
    { name: "text that is not JSON", committed: '{ "files": ["a"', currency: "out-of-date" },
  ])("finds a JSON projection holding $name $currency", ({ committed, currency }) => {
    const file = createRepoPath("hone.oxlint.json");
    assert(file.outcome === "ok");

    const found = mapCommittedToCurrency({
      projected: {
        file: file.value,
        text: '{\n  "files": [\n    "a"\n  ]\n}\n',
      },
      committed,
    });

    expect(found).toBe(currency);
  });

  it.each([
    { name: "the same text", committed: "export default [];\n", currency: "current" },
    { name: "Windows line ends", committed: "export default [];\r\n", currency: "current" },
    { name: "other spacing", committed: "export default [ ];\n", currency: "out-of-date" },
  ])("finds a module projection holding $name $currency", ({ committed, currency }) => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");

    const found = mapCommittedToCurrency({
      projected: { file: file.value, text: "export default [];\n" },
      committed,
    });

    expect(found).toBe(currency);
  });
});
