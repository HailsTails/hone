import { findCausalFaults } from "./causal-faults.ts";
import type { WhyChainFault } from "./why-chain-fault.ts";
import {
  createFaulted,
  createRead,
  type Drafted,
  listFaults,
  type ReadEvidence,
  type Reading,
  readAnswer,
  readFive,
  readLink,
  readOwner,
  readRootCause,
  readWhys,
  type WhysDraft,
} from "./why-chain-parts.ts";
import type { WhyChain } from "./why-chain.ts";

export type WhyChainDraft = Drafted<Omit<WhyChain, "whys">> & WhysDraft;

const PROSE_LOOKALIKES =
  /\b(?:e\.g\b\.?|i\.e\b\.?|a\.k\.a\.|etc\.|[ap]\.m\.)|(?<![\w./\\-])(?:and\/or|n\/a|w\/o|yes\/no)(?![\w./\\-])/gi;
const CHECKABLE_LOCATORS: readonly RegExp[] = [
  /https?:\/\/\S/i,
  /[\w.-][\\/][\w.-]/,
  /(?:^|[\s(\x60'"])(?:\*|[\w-]+)(?:\.[\w-]+)*\.[a-z][a-z0-9]{0,9}\b/,
  /(?:^|[\s(\x60'"])\.[a-z][\w-]+\b/,
  /\d/,
];

const readLocated = (request: {
  readonly evidence: string | undefined;
  readonly missing: WhyChainFault;
  readonly unlocated: WhyChainFault;
}): Reading<string> => {
  const evidence = readAnswer({ answer: request.evidence, missing: request.missing });
  if (evidence.outcome === "failed") {
    return evidence;
  }
  const cited = evidence.value.replace(PROSE_LOOKALIKES, " ");
  return CHECKABLE_LOCATORS.some((locator) => locator.test(cited))
    ? evidence
    : createFaulted(request.unlocated);
};

const readLocatedEvidence: ReadEvidence = ({ evidence, position }) =>
  readLocated({
    evidence,
    missing: { kind: "evidence-missing", position },
    unlocated: { kind: "evidence-unlocated", position },
  });

const findUnlinkedFaults = (request: {
  readonly drafts: WhysDraft["whys"];
  readonly rootCause: Reading<string>;
  readonly readback: Reading<string>;
}): readonly WhyChainFault[] => {
  const { drafts, rootCause, readback } = request;
  const whys = readFive({ drafts, read: readLink });
  return whys.outcome === "failed" ||
    rootCause.outcome === "failed" ||
    readback.outcome === "failed"
    ? []
    : findCausalFaults({
        chain: { whys: whys.value, rootCause: rootCause.value, readback: readback.value },
      });
};

export const createWhyChain = (request: { readonly draft: WhyChainDraft }): Reading<WhyChain> => {
  const { draft } = request;
  const whys = readWhys({ drafts: draft.whys, readEvidence: readLocatedEvidence });
  const rootCause = readRootCause(draft);
  const rootEvidence = readLocated({
    evidence: draft.rootEvidence,
    missing: { kind: "root-evidence-missing" },
    unlocated: { kind: "root-evidence-unlocated" },
  });
  const readback = readAnswer({ answer: draft.readback, missing: { kind: "readback-missing" } });
  const owner = readOwner(draft);
  const causal = findUnlinkedFaults({ drafts: draft.whys, rootCause, readback });
  if (
    whys.outcome === "failed" ||
    rootCause.outcome === "failed" ||
    rootEvidence.outcome === "failed" ||
    readback.outcome === "failed" ||
    owner.outcome === "failed" ||
    causal.length > 0
  ) {
    return {
      outcome: "failed",
      error: [...listFaults([whys, rootCause, rootEvidence, readback, owner]), ...causal],
    };
  }
  return createRead({
    whys: whys.value,
    rootCause: rootCause.value,
    rootEvidence: rootEvidence.value,
    readback: readback.value,
    owner: owner.value,
  });
};
