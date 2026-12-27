import type { Result } from "../result.ts";
import { findCausalFaults } from "./causal-faults.ts";
import type { LegacyWhyChain } from "./discipline-exceptions/version-one-why-chain.ts";
import type { WhyChainFault } from "./why-chain-fault.ts";
import type { FiveOf, Why, WhyChain } from "./why-chain.ts";

type Drafted<Value> = { readonly [Field in keyof Value]?: Value[Field] | undefined };

type WhysDraft = { readonly whys?: readonly Drafted<Why>[] | undefined };

export type WhyChainDraft = Drafted<Omit<WhyChain, "whys">> & WhysDraft;

export type LegacyWhyChainDraft = Drafted<Omit<LegacyWhyChain, "whys">> & WhysDraft;

type Reading<Value> = Result<Value, readonly WhyChainFault[]>;

type ReadEvidence = (request: {
  readonly evidence: string | undefined;
  readonly position: number;
}) => Reading<string>;

const RESTATEMENT_PHRASES = [
  String.raw`(?:the\s+)?(?:gate|check|ci|build|lint|test)s?\s+(?:was|were|is|are)\s+(?:failing|red|broken)`,
  String.raw`(?:there\s+was\s+)?no\s+time`,
  String.raw`we\s+(?:had\s+no|ran\s+out\s+of)\s+time`,
  String.raw`(?:it\s+(?:is|was)\s+)?out\s+of\s+scope`,
  String.raw`(?:it\s+(?:is|was)\s+)?(?:the\s+|an?\s+)?existing\s+(?:code|convention|pattern)`,
  String.raw`(?:a\s+|the\s+)?time\s+constraint`,
  String.raw`(?:a\s+|the\s+)?deadline`,
];

const RESTATEMENT_OPENING = new RegExp(
  String.raw`^(?:because\s+(?:of\s+)?)?(?:${RESTATEMENT_PHRASES.join("|")})\b`,
  "i",
);

const WHYS_IN_A_CHAIN = 5;
const MINIMUM_ANSWER_CHARACTERS = 12;
const MINIMUM_OWNER_CHARACTERS = 2;
const ONE_REPEATED_CHARACTER = /^(.)\1+$/;
const PROSE_LOOKALIKES =
  /\b(?:e\.g\b\.?|i\.e\b\.?|a\.k\.a\.|etc\.|[ap]\.m\.)|(?<![\w./\\-])(?:and\/or|n\/a|w\/o|yes\/no)(?![\w./\\-])/gi;
const CHECKABLE_LOCATORS: readonly RegExp[] = [
  /https?:\/\/\S/i,
  /[\w.-][\\/][\w.-]/,
  /(?:^|[\s(\x60'"])(?:\*|[\w-]+)(?:\.[\w-]+)*\.[a-z][a-z0-9]{0,9}\b/,
  /(?:^|[\s(\x60'"])\.[a-z][\w-]+\b/,
  /\d/,
];

const createRead = <Read>(read: Read): Reading<Read> => ({ outcome: "ok", value: read });

const createFaulted = (fault: WhyChainFault): Reading<never> => ({
  outcome: "failed",
  error: [fault],
});

const listFaults = (readings: readonly Reading<unknown>[]): readonly WhyChainFault[] =>
  readings.flatMap((reading) => (reading.outcome === "failed" ? reading.error : []));

const readFive = <Draft, Value>(request: {
  readonly drafts: readonly Draft[] | undefined;
  readonly read: (each: { readonly draft: Draft; readonly position: number }) => Reading<Value>;
}): Reading<FiveOf<Value>> => {
  const { drafts, read } = request;
  if (drafts === undefined || drafts.length !== WHYS_IN_A_CHAIN) {
    return createFaulted({ kind: "whys-not-five" });
  }
  const first = read({ draft: drafts[0], position: 0 });
  const second = read({ draft: drafts[1], position: 1 });
  const third = read({ draft: drafts[2], position: 2 });
  const fourth = read({ draft: drafts[3], position: 3 });
  const fifth = read({ draft: drafts[4], position: 4 });
  if (
    first.outcome === "failed" ||
    second.outcome === "failed" ||
    third.outcome === "failed" ||
    fourth.outcome === "failed" ||
    fifth.outcome === "failed"
  ) {
    return { outcome: "failed", error: listFaults([first, second, third, fourth, fifth]) };
  }
  return createRead([first.value, second.value, third.value, fourth.value, fifth.value]);
};

const readText = (request: {
  readonly text: string | undefined;
  readonly minimum: number;
  readonly missing: WhyChainFault;
}): Reading<string> =>
  request.text === undefined || request.text.trim().length < request.minimum
    ? createFaulted(request.missing)
    : createRead(request.text);

const readAnswer = (request: {
  readonly answer: string | undefined;
  readonly missing: WhyChainFault;
}): Reading<string> => {
  const text = readText({
    text: request.answer,
    minimum: MINIMUM_ANSWER_CHARACTERS,
    missing: request.missing,
  });
  return text.outcome === "ok" && ONE_REPEATED_CHARACTER.test(text.value.trim())
    ? createFaulted(request.missing)
    : text;
};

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

const readStatedEvidence: ReadEvidence = ({ evidence, position }) =>
  readAnswer({ answer: evidence, missing: { kind: "evidence-missing", position } });

const readLocatedEvidence: ReadEvidence = ({ evidence, position }) =>
  readLocated({
    evidence,
    missing: { kind: "evidence-missing", position },
    unlocated: { kind: "evidence-unlocated", position },
  });

const readLink = (request: {
  readonly draft: Drafted<Why>;
  readonly position: number;
}): Reading<Pick<Why, "why" | "because">> => {
  const { draft, position } = request;
  const why = readText({
    text: draft.why,
    minimum: 1,
    missing: { kind: "question-missing", position },
  });
  const because = readAnswer({
    answer: draft.because,
    missing: { kind: "answer-missing", position },
  });
  return why.outcome === "failed" || because.outcome === "failed"
    ? { outcome: "failed", error: listFaults([why, because]) }
    : createRead({ why: why.value, because: because.value });
};

const readWhys = (request: {
  readonly drafts: WhysDraft["whys"];
  readonly readEvidence: ReadEvidence;
}): Reading<WhyChain["whys"]> =>
  readFive({
    drafts: request.drafts,
    read: ({ draft, position }): Reading<Why> => {
      const link = readLink({ draft, position });
      const evidence = request.readEvidence({ evidence: draft.evidence, position });
      return link.outcome === "failed" || evidence.outcome === "failed"
        ? { outcome: "failed", error: listFaults([link, evidence]) }
        : createRead({ ...link.value, evidence: evidence.value });
    },
  });

const readRootCause = (request: { readonly rootCause?: string | undefined }): Reading<string> => {
  const rootCause = readAnswer({
    answer: request.rootCause,
    missing: { kind: "root-cause-missing" },
  });
  return rootCause.outcome === "ok" && RESTATEMENT_OPENING.test(rootCause.value.trim())
    ? createFaulted({ kind: "root-cause-restates-the-exception" })
    : rootCause;
};

const readOwner = (request: { readonly owner?: string | undefined }): Reading<string> =>
  readText({
    text: request.owner,
    minimum: MINIMUM_OWNER_CHARACTERS,
    missing: { kind: "owner-missing" },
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
