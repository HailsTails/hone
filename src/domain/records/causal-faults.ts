import { type Stems, stemsOf, stemsShared, stemsWithout, wordsOf } from "./chain-stems.ts";
import type { CausalFault } from "./why-chain-fault.ts";
import type { FiveOf, Why, WhyChain } from "./why-chain.ts";

export type LinkedChain = Pick<WhyChain, "rootCause" | "readback"> & {
  readonly whys: FiveOf<Pick<Why, "why" | "because">>;
};

const MINIMUM_SYMPTOM_STEMS_NAMED = 2;
const MINIMUM_NEW_STEM_SHARE = 0.25;
const THEREFORE = /\btherefore\b/i;

const findSymptomFaults = (request: { readonly symptom: Stems }): readonly CausalFault[] =>
  request.symptom.size === 0 ? [{ kind: "symptom-unnamed" }] : [];

const findRestatedAnswers = (request: {
  readonly answers: readonly Stems[];
  readonly introduced: readonly Stems[];
}): readonly CausalFault[] =>
  request.introduced.flatMap((cause, position) =>
    cause.size === 0 || cause.size < MINIMUM_NEW_STEM_SHARE * (request.answers[position]?.size ?? 0)
      ? [{ kind: "answer-restated", position }]
      : [],
  );

const findUnlinkedWhys = (request: {
  readonly whys: LinkedChain["whys"];
  readonly introduced: readonly Stems[];
}): readonly CausalFault[] =>
  request.introduced.slice(0, -1).flatMap((cause, position) =>
    cause.size > 0 &&
    stemsShared({ left: cause, right: stemsOf({ text: request.whys[position + 1]?.why ?? "" }) })
      .size === 0
      ? [
          {
            kind: "cause-not-asked-about",
            position: position + 1,
            cause: wordsOf({ stems: cause }),
          },
        ]
      : [],
  );

const findRootCauseFaults = (request: {
  readonly rootCause: string;
  readonly fifthCause: Stems;
}): readonly CausalFault[] =>
  request.fifthCause.size > 0 &&
  stemsShared({ left: request.fifthCause, right: stemsOf({ text: request.rootCause }) }).size === 0
    ? [{ kind: "root-cause-unlinked", cause: wordsOf({ stems: request.fifthCause }) }]
    : [];

const findReadbackFaults = (request: {
  readonly readback: string;
  readonly rootCause: string;
  readonly symptom: Stems;
}): readonly CausalFault[] => {
  const readback = stemsOf({ text: request.readback });
  const root = stemsOf({ text: request.rootCause });
  const symptomNamed = stemsShared({ left: request.symptom, right: readback }).size;
  const unread: readonly CausalFault[] = THEREFORE.test(request.readback)
    ? []
    : [{ kind: "readback-without-therefore" }];
  const rootless: readonly CausalFault[] =
    root.size > 0 && stemsShared({ left: root, right: readback }).size === 0
      ? [{ kind: "readback-root-unnamed", root: wordsOf({ stems: root }) }]
      : [];
  const symptomless: readonly CausalFault[] =
    symptomNamed < Math.min(MINIMUM_SYMPTOM_STEMS_NAMED, request.symptom.size)
      ? [{ kind: "readback-symptom-unnamed", symptom: wordsOf({ stems: request.symptom }) }]
      : [];
  return [...unread, ...rootless, ...symptomless];
};

export const findCausalFaults = (request: {
  readonly chain: LinkedChain;
}): readonly CausalFault[] => {
  const { whys, rootCause, readback } = request.chain;
  const symptom = stemsOf({ text: whys[0].why });
  const answers = whys.map((step) => stemsOf({ text: step.because }));
  const introduced = answers.map((answer, position) =>
    stemsWithout({ stems: answer, excluded: [symptom, ...answers.slice(0, position)] }),
  );
  return [
    ...findSymptomFaults({ symptom }),
    ...findRestatedAnswers({ answers, introduced }),
    ...findUnlinkedWhys({ whys, introduced }),
    ...findRootCauseFaults({ rootCause, fifthCause: introduced[4] ?? new Map() }),
    ...findReadbackFaults({ readback, rootCause, symptom }),
  ];
};
