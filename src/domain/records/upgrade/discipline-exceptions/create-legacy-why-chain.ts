import {
  createRead,
  type Drafted,
  listFaults,
  type ReadEvidence,
  type Reading,
  readAnswer,
  readOwner,
  readRootCause,
  readWhys,
  type WhysDraft,
} from "../../why-chain-parts.ts";
import type { LegacyWhyChain } from "./version-one-why-chain.ts";

export type LegacyWhyChainDraft = Drafted<Omit<LegacyWhyChain, "whys">> & WhysDraft;

const readStatedEvidence: ReadEvidence = ({ evidence, position }) =>
  readAnswer({ answer: evidence, missing: { kind: "evidence-missing", position } });

export const createLegacyWhyChain = (request: {
  readonly draft: LegacyWhyChainDraft;
}): Reading<LegacyWhyChain> => {
  const { draft } = request;
  const whys = readWhys({ drafts: draft.whys, readEvidence: readStatedEvidence });
  const rootCause = readRootCause(draft);
  const owner = readOwner(draft);
  return whys.outcome === "failed" || rootCause.outcome === "failed" || owner.outcome === "failed"
    ? { outcome: "failed", error: listFaults([whys, rootCause, owner]) }
    : createRead({ whys: whys.value, rootCause: rootCause.value, owner: owner.value });
};
