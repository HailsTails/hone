import type { Result } from "../result.ts";
import type { WhyChainFault } from "./why-chain-fault.ts";
import type { FiveOf, Why, WhyChain } from "./why-chain.ts";

export type Drafted<Value> = { readonly [Field in keyof Value]?: Value[Field] | undefined };

export type WhysDraft = { readonly whys?: readonly Drafted<Why>[] | undefined };

export type Reading<Value> = Result<Value, readonly WhyChainFault[]>;

export type ReadEvidence = (request: {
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

export const createRead = <Read>(read: Read): Reading<Read> => ({ outcome: "ok", value: read });

export const createFaulted = (fault: WhyChainFault): Reading<never> => ({
  outcome: "failed",
  error: [fault],
});

export const listFaults = (readings: readonly Reading<unknown>[]): readonly WhyChainFault[] =>
  readings.flatMap((reading) => (reading.outcome === "failed" ? reading.error : []));

export const readFive = <Draft, Value>(request: {
  readonly drafts: readonly Draft[] | undefined;
  readonly read: (each: { readonly draft: Draft; readonly position: number }) => Reading<Value>;
}): Reading<FiveOf<Value>> => {
  const { drafts, read } = request;
  if (drafts === undefined || drafts.length !== WHYS_IN_A_CHAIN) {
    return createFaulted({ kind: "whys-not-five" });
  }
  const readings = drafts.map((draft, position) => read({ draft, position }));
  const [first, second, third, fourth, fifth] = readings;
  if (
    first?.outcome !== "ok" ||
    second?.outcome !== "ok" ||
    third?.outcome !== "ok" ||
    fourth?.outcome !== "ok" ||
    fifth?.outcome !== "ok"
  ) {
    return { outcome: "failed", error: listFaults(readings) };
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

export const readAnswer = (request: {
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

export const readLink = (request: {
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

export const readWhys = (request: {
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

export const readRootCause = (request: {
  readonly rootCause?: string | undefined;
}): Reading<string> => {
  const rootCause = readAnswer({
    answer: request.rootCause,
    missing: { kind: "root-cause-missing" },
  });
  return rootCause.outcome === "ok" && RESTATEMENT_OPENING.test(rootCause.value.trim())
    ? createFaulted({ kind: "root-cause-restates-the-exception" })
    : rootCause;
};

export const readOwner = (request: { readonly owner?: string | undefined }): Reading<string> =>
  readText({
    text: request.owner,
    minimum: MINIMUM_OWNER_CHARACTERS,
    missing: { kind: "owner-missing" },
  });
