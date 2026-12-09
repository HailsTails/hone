import { expect, it } from "vitest";

import { mapMembersToRenamed, type WalkerContractMember } from "./walker-contract-renames.ts";

it.each<{
  readonly contract: WalkerContractMember;
  readonly members: Readonly<Record<string, () => void>>;
  readonly renamed: readonly { readonly old: string; readonly current: string }[];
}>([
  {
    contract: "module-check",
    members: { prepare: () => {} },
    renamed: [{ old: "prepare", current: "createCheck" }],
  },
  {
    contract: "prepared-check",
    members: { prepareFile: () => {}, finish: () => {} },
    renamed: [
      { old: "prepareFile", current: "createFileCheck" },
      { old: "finish", current: "readHits" },
    ],
  },
  {
    contract: "file-check",
    members: { finish: () => {} },
    renamed: [{ old: "finish", current: "mapCodeLinesToHits" }],
  },
  {
    contract: "observers",
    members: { enter: () => {}, leave: () => {}, comment: () => {}, finish: () => {} },
    renamed: [
      { old: "enter", current: "readNode" },
      { old: "leave", current: "readNodeEnd" },
      { old: "comment", current: "readComment" },
      { old: "finish", current: "readHits" },
    ],
  },
])("names each version 2 member of a $contract with its version 3 name", (row) => {
  const renamed = mapMembersToRenamed({ members: row.members, contract: row.contract });

  expect(renamed).toEqual(row.renamed);
});

it("names a version 2 member beside its version 3 name", () => {
  const members = { finish: () => {}, readHits: () => {} };

  const renamed = mapMembersToRenamed({ members, contract: "prepared-check" });

  expect(renamed).toEqual([{ old: "finish", current: "readHits" }]);
});

it("names nothing for a value with no members", () => {
  const members = "createCheck";

  const renamed = mapMembersToRenamed({ members, contract: "module-check" });

  expect(renamed).toEqual([]);
});
