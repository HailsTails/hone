import { describe, expect, it } from "vitest";

import { type CasingChoice, type FolderCasing, mapFolderCasingToChoice } from "./casing.ts";

describe("mapFolderCasingToChoice", () => {
  it.each<{ readonly name: string; readonly casing: FolderCasing; readonly choice: CasingChoice }>([
    {
      name: "a file name casing",
      casing: { folders: ["."], files: ["camelCase"] },
      choice: "chosen",
    },
    {
      name: "a casing for one kind of identifier",
      casing: { folders: ["."], identifiers: { type: ["snake_case"] } },
      choice: "chosen",
    },
    { name: "folders alone", casing: { folders: ["."] }, choice: "unchosen" },
    {
      name: "identifiers of no kind",
      casing: { folders: ["."], identifiers: {} },
      choice: "unchosen",
    },
  ])("gives $choice for an entry with $name", ({ casing, choice }) => {
    const given = mapFolderCasingToChoice(casing);

    expect(given).toBe(choice);
  });
});
