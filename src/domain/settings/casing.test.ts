import { describe, expect, it } from "vitest";

import {
  type CasingChoice,
  type CasingReach,
  type FolderCasing,
  mapCheckToCasingReach,
  mapFolderCasingToChoice,
  mapFolderCasingToReaches,
} from "./casing.ts";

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

describe("mapFolderCasingToReaches", () => {
  it.each<{
    readonly name: string;
    readonly casing: FolderCasing;
    readonly reaches: readonly CasingReach[];
  }>([
    {
      name: "both parts",
      casing: { folders: ["."], files: ["camelCase"], identifiers: { type: ["snake_case"] } },
      reaches: ["files", "identifiers"],
    },
    {
      name: "file names, with identifiers of no kind",
      casing: { folders: ["."], files: ["camelCase"], identifiers: {} },
      reaches: ["files"],
    },
    {
      name: "identifiers alone",
      casing: { folders: ["."], identifiers: { type: ["snake_case"] } },
      reaches: ["identifiers"],
    },
  ])("lists the parts an entry chooses, for $name", ({ casing, reaches }) => {
    const listed = mapFolderCasingToReaches(casing);

    expect(listed).toEqual(reaches);
  });
});

describe("mapCheckToCasingReach", () => {
  it.each([
    { address: "name-off-its-casing#filename-case", reach: "files" },
    { address: "name-off-its-casing#naming-convention", reach: "identifiers" },
  ] as const)("gives $address the $reach", ({ address, reach }) => {
    const given = mapCheckToCasingReach(address);

    expect(given).toBe(reach);
  });

  it("gives no part to a check that judges no casing", () => {
    const reach = mapCheckToCasingReach("positional-parameters#parameter-count");

    expect(reach).toBeUndefined();
  });
});
