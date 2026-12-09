import { z } from "zod";

import type { RenamedMember } from "../../../../domain/runner/runner-failure.ts";

export type WalkerContractMember = "module-check" | "prepared-check" | "file-check" | "observers";

const WALKER_CONTRACT_RENAMES: Readonly<Record<WalkerContractMember, readonly RenamedMember[]>> = {
  "module-check": [{ old: "prepare", current: "createCheck" }],
  "prepared-check": [
    { old: "prepareFile", current: "createFileCheck" },
    { old: "finish", current: "readHits" },
  ],
  "file-check": [
    { old: "begin", current: "createObservers" },
    { old: "finish", current: "mapCodeLinesToHits" },
  ],
  observers: [
    { old: "enter", current: "readNode" },
    { old: "leave", current: "readNodeEnd" },
    { old: "comment", current: "readComment" },
    { old: "finish", current: "readHits" },
  ],
};

const membersSchema = z.record(z.string(), z.unknown());

export const mapMembersToRenamed = (request: {
  readonly members: unknown;
  readonly contract: WalkerContractMember;
}): readonly RenamedMember[] => {
  const members = membersSchema.safeParse(request.members);
  return members.success
    ? WALKER_CONTRACT_RENAMES[request.contract].filter(
        ({ old, current }) => old in members.data && !(current in members.data),
      )
    : [];
};
