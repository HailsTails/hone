import { describe, expect, it } from "vitest";

import { findCausalFaults, type LinkedChain } from "./causal-faults.ts";
import type { CausalFault } from "./why-chain-fault.ts";

const CAUSAL_CHAIN: LinkedChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
};

const [FIRST, SECOND, THIRD, FOURTH, FIFTH] = CAUSAL_CHAIN.whys;

const PADDING_ROOT = {
  why: "Why does the root hold?",
  because: "the root is recorded below",
};

const OBJECTION_LIST: LinkedChain = {
  whys: [
    {
      why: "Why does built-targets.ts import the Node file reader and YAML parser?",
      because:
        "It implements BuiltTargetSource for the actual admin build, reading config.yml and decoding YAML at one outer boundary.",
    },
    {
      why: "Why must acceptance read the built YAML?",
      because:
        "Sveltia navigation targets must come from the same generated configuration that the pinned browser runtime loads.",
    },
    {
      why: "Why keep these dependencies out of the traversal?",
      because:
        "The acceptance spec consumes readonly CollectionTarget records and does not read files or parse YAML itself.",
    },
    {
      why: "Why authorise this file alone?",
      because:
        "BuiltTargetSource confines the platform reader and parser while readBuiltTargetsWith accepts typed fakes in its boundary tests.",
    },
    {
      why: "Why does this remain outside production?",
      because:
        "Only the browser acceptance harness imports this built-artifact adapter; CMS startup still loads its own unchanged configuration.",
    },
  ],
  rootCause:
    "Acceptance derives navigation targets from a real built artifact, so its Node reader and YAML parser need one confined adapter.",
  readback:
    "The adapter is confined, therefore built-targets.ts imports the Node file reader and YAML parser.",
};

const LINE_NUMBER_PUSH_BACK: LinkedChain = {
  ...CAUSAL_CHAIN,
  whys: [
    {
      why: "Why is no artefact edited?",
      because: "Because the wrong coordinates are written in two lens reports",
    },
    {
      why: "Why can the lead not correct them?",
      because:
        "Because Step 6 says the scribe preserves each lens's reported location and requests that lens's own supplement",
    },
    {
      why: "Why does that leave the findings answerable?",
      because: "Because each finding also names its case id, C-79 and C-77, which resolve uniquely",
    },
    {
      why: "Why is that enough for re-review?",
      because: "Because both cases were fixed under F1, F2 and G2 above",
    },
    PADDING_ROOT,
  ],
};

const RAW_HTML_KNOWN_LIMIT: LinkedChain = {
  ...CAUSAL_CHAIN,
  whys: [
    {
      why: "Why is this left as it is?",
      because: "Because no catalogue file holds HTML in either description",
    },
    {
      why: "Why would it not reach a shopper?",
      because:
        "Because only a closed set of editors behind Cloudflare Access can write descriptions, and each save opens a pull request with a storefront preview",
    },
    {
      why: "Why is that enough?",
      because:
        "Because PD-1 condition 3 starts handling at nothing, recorded once as a known limit, and climbs only for a harm ordinary use reaches",
    },
    {
      why: "Why not make it consistent with FR-4 anyway?",
      because:
        "Because consistency with another requirement is not a reason under PD-1 condition 1",
    },
    PADDING_ROOT,
  ],
};

const PRONOUN_LINKS: LinkedChain = {
  whys: [
    {
      why: "Why does the lint gate flag the factory file?",
      because: "Our factory module declares a class instead of exporting functions.",
    },
    {
      why: "Why is our approach acceptable here?",
      because: "The lead signed off about a month ago in review.",
    },
    {
      why: "Why is the sign-off binding?",
      because: "Nobody objected after hearing the proposal at standup.",
    },
    {
      why: "Why does it matter what happened after?",
      because: "Silence counts as consent, according to your team lead.",
    },
    {
      why: "Why should your view decide it?",
      because: "The charter gives the lead the final call on module shape.",
    },
  ],
  rootCause: "The charter gives the lead the final call on module shape.",
  readback: "The lead holds the final call, therefore the lint gate flags the factory file.",
};

const CONTRACTION_LINKS: LinkedChain = {
  whys: [
    {
      why: "Why does the lint gate flag the factory file?",
      because: "Our factory module declares a class, so it doesn't export functions.",
    },
    {
      why: "Why doesn't the team just rewrite it now?",
      because: "A rewrite isn't scheduled before the release freeze.",
    },
    {
      why: "Why isn't a later fix acceptable instead?",
      because: "The release manager didn't approve extra work in this cycle.",
    },
    {
      why: "Why didn't anyone ask again?",
      because: "The request wasn't raised at the planning meeting.",
    },
    {
      why: "Why wasn't that enough of a signal?",
      because: "The charter gives the lead the final call on module shape.",
    },
  ],
  rootCause: "The charter gives the lead the final call on module shape.",
  readback: "The charter gives the lead the call, therefore the lint gate flags the factory file.",
};

const RESTATED_REASON: LinkedChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
    },
    {
      why: "Why does the matcher accept only lowercase slugs?",
      because:
        "Its pattern allows lowercase slugs alone, so uppercase letters in tracker ids fail it.",
    },
    {
      why: "Why does the pattern allow lowercase alone?",
      because:
        "The matcher was written to take lowercase slugs, which is why uppercase tracker letters fail.",
    },
    {
      why: "Why was the matcher written to take lowercase?",
      because:
        "Lowercase slugs are what the matcher pattern takes; uppercase ids are refused by it.",
    },
    {
      why: "Why are uppercase ids refused by the pattern?",
      because:
        "The pattern only matches lowercase slug letters, so uppercase tracker ids never match.",
    },
  ],
  rootCause: "The pattern only matches lowercase slug letters.",
  readback:
    "The pattern matches only lowercase slugs, therefore the audit refuses tracker ids in carve-out names.",
};

describe("findCausalFaults", () => {
  it("finds none in five linked whys, a root cause and a readback", () => {
    const faults = findCausalFaults({ chain: CAUSAL_CHAIN });

    expect(faults).toEqual([]);
  });

  it("links a why and a readback through a plural and its singular", () => {
    const chain: LinkedChain = {
      ...CAUSAL_CHAIN,
      whys: [
        {
          ...FIRST,
          because: "Each finding becomes one string, and tracker ids carry uppercase letters.",
        },
        { ...SECOND, why: "Why does each of the findings become strings?" },
        THIRD,
        FOURTH,
        FIFTH,
      ],
      readback:
        "Older tools still carry pre-monorepo patterns, therefore the audit refuses a tracker id in a carve-out name.",
    };

    const faults = findCausalFaults({ chain });

    expect(faults).toEqual([]);
  });

  it("finds none where a quarter of an answer is new and the readback names two of the symptom's words", () => {
    const chain: LinkedChain = {
      ...CAUSAL_CHAIN,
      whys: [
        FIRST,
        SECOND,
        THIRD,
        FOURTH,
        { ...FIFTH, because: "The audit matcher accepts monorepo." },
      ],
      readback: "Older tools carry pre-monorepo patterns, therefore the audit refuses.",
    };

    const faults = findCausalFaults({ chain });

    expect(faults).toEqual([]);
  });

  it.each<{
    readonly name: string;
    readonly changed: Partial<LinkedChain>;
    readonly found: CausalFault;
  }>([
    {
      name: "a first why that names no symptom",
      changed: { whys: [{ ...FIRST, why: "Why is this here?" }, SECOND, THIRD, FOURTH, FIFTH] },
      found: { kind: "symptom-unnamed" },
    },
    {
      name: "an answer that reorders an earlier answer's words",
      changed: {
        whys: [
          FIRST,
          SECOND,
          THIRD,
          {
            ...FOURTH,
            because:
              "When the audit landed, no shared slug type existed, so each tool wrote its own pattern.",
          },
          FIFTH,
        ],
      },
      found: { kind: "answer-restated", position: 3 },
    },
    {
      name: "a why that names its subject only by pronoun, with the cause it should ask about",
      changed: {
        whys: [
          { ...FIRST, because: "Uppercase letters fail." },
          { ...SECOND, why: "Why is that the case?" },
          THIRD,
          FOURTH,
          FIFTH,
        ],
      },
      found: {
        kind: "cause-not-asked-about",
        position: 1,
        cause: ["uppercase", "letters", "fail"],
      },
    },
    {
      name: "a why that names only the symptom's own subject",
      changed: {
        whys: [
          FIRST,
          { ...SECOND, because: "Git folds case." },
          { ...THIRD, why: "Why does the audit refuse these names at all?" },
          FOURTH,
          FIFTH,
        ],
      },
      found: { kind: "cause-not-asked-about", position: 2, cause: ["git", "folds", "case"] },
    },
    {
      name: "a fifth answer with nothing new, and no root cause to link to it",
      changed: {
        whys: [FIRST, SECOND, THIRD, FOURTH, { ...FIFTH, because: "The audit has a matcher." }],
      },
      found: { kind: "answer-restated", position: 4 },
    },
    {
      name: "a root cause that names nothing the fifth answer introduced",
      changed: {
        whys: [FIRST, SECOND, THIRD, FOURTH, { ...FIFTH, because: "The monorepo move waited." }],
        rootCause: "Older tools hold patterns by design.",
      },
      found: { kind: "root-cause-unlinked", cause: ["monorepo", "move", "waited"] },
    },
    {
      name: "a readback with no therefore",
      changed: {
        readback:
          "Older tools carry pre-monorepo patterns, so the audit refuses tracker ids in carve-out names.",
      },
      found: { kind: "readback-without-therefore" },
    },
    {
      name: "a readback that never names the root",
      changed: {
        rootCause: "The monorepo move waited.",
        readback:
          "The matcher is lowercase, therefore the audit refuses tracker ids in carve-out names.",
      },
      found: { kind: "readback-root-unnamed", root: ["monorepo", "move", "waited"] },
    },
    {
      name: "a root cause of function words alone, only as unlinked",
      changed: {
        whys: [FIRST, SECOND, THIRD, FOURTH, { ...FIFTH, because: "The monorepo move waited." }],
        rootCause: "It is about all of that.",
      },
      found: { kind: "root-cause-unlinked", cause: ["monorepo", "move", "waited"] },
    },
    {
      name: "a readback that never names the symptom",
      changed: {
        readback: "Older tools carry pre-monorepo patterns, therefore the matcher is lowercase.",
      },
      found: {
        kind: "readback-symptom-unnamed",
        symptom: ["audit", "refuse", "tracker", "ids", "carve", "names"],
      },
    },
  ])("finds $name", ({ changed, found }) => {
    const chain: LinkedChain = { ...CAUSAL_CHAIN, ...changed };

    const faults = findCausalFaults({ chain });

    expect(faults).toEqual([found]);
  });

  it.each<{
    readonly name: string;
    readonly chain: LinkedChain;
    readonly found: readonly CausalFault[];
  }>([
    {
      name: "a list of objections",
      chain: OBJECTION_LIST,
      found: [
        { kind: "cause-not-asked-about", position: 2, cause: expect.any(Array) },
        { kind: "cause-not-asked-about", position: 3, cause: expect.any(Array) },
        { kind: "cause-not-asked-about", position: 4, cause: expect.any(Array) },
      ],
    },
    {
      name: "a push-back on line numbers, with a padded fifth why",
      chain: LINE_NUMBER_PUSH_BACK,
      found: [
        {
          kind: "cause-not-asked-about",
          position: 1,
          cause: ["wrong", "coordinates", "written", "two", "lens", "reports"],
        },
        {
          kind: "cause-not-asked-about",
          position: 2,
          cause: ["step", "says", "scribe", "preserves", "location", "requests", "supplement"],
        },
        {
          kind: "cause-not-asked-about",
          position: 3,
          cause: ["finding", "names", "case", "resolve", "uniquely"],
        },
        { kind: "cause-not-asked-about", position: 4, cause: ["fixed"] },
        { kind: "root-cause-unlinked", cause: ["root", "recorded"] },
        { kind: "readback-symptom-unnamed", symptom: ["artefact", "edited"] },
      ],
    },
    {
      name: "a known limit on raw HTML, with a padded fifth why",
      chain: RAW_HTML_KNOWN_LIMIT,
      found: [
        {
          kind: "cause-not-asked-about",
          position: 1,
          cause: ["catalogue", "file", "holds", "html", "description"],
        },
        {
          kind: "cause-not-asked-about",
          position: 2,
          cause: [
            "closed",
            "set",
            "editors",
            "cloudflare",
            "access",
            "write",
            "save",
            "opens",
            "pull",
            "request",
            "storefront",
            "preview",
          ],
        },
        {
          kind: "cause-not-asked-about",
          position: 3,
          cause: [
            "condition",
            "starts",
            "handling",
            "recorded",
            "known",
            "limit",
            "climbs",
            "harm",
            "ordinary",
            "use",
            "reaches",
          ],
        },
        {
          kind: "cause-not-asked-about",
          position: 4,
          cause: ["consistency", "requirement", "reason"],
        },
        { kind: "root-cause-unlinked", cause: ["root"] },
        { kind: "readback-symptom-unnamed", symptom: ["left"] },
      ],
    },
    {
      name: "links through our, after and your",
      chain: PRONOUN_LINKS,
      found: [
        {
          kind: "cause-not-asked-about",
          position: 1,
          cause: ["module", "declares", "class", "exporting", "functions"],
        },
        {
          kind: "cause-not-asked-about",
          position: 3,
          cause: ["objected", "hearing", "proposal", "standup"],
        },
        {
          kind: "cause-not-asked-about",
          position: 4,
          cause: ["silence", "counts", "consent", "according", "team"],
        },
      ],
    },
    {
      name: "links through negative contractions",
      chain: CONTRACTION_LINKS,
      found: [
        {
          kind: "cause-not-asked-about",
          position: 1,
          cause: ["module", "declares", "class", "export", "functions"],
        },
        {
          kind: "cause-not-asked-about",
          position: 2,
          cause: ["rewrite", "scheduled", "release", "freeze"],
        },
        {
          kind: "cause-not-asked-about",
          position: 3,
          cause: ["manager", "approve", "extra", "work", "cycle"],
        },
        {
          kind: "cause-not-asked-about",
          position: 4,
          cause: ["request", "raised", "planning", "meeting"],
        },
      ],
    },
    {
      name: "one reason restated in other words",
      chain: RESTATED_REASON,
      found: [
        { kind: "answer-restated", position: 2 },
        { kind: "answer-restated", position: 3 },
        { kind: "answer-restated", position: 4 },
      ],
    },
  ])("finds every fault, in chain order, in $name", ({ chain, found }) => {
    const faults = findCausalFaults({ chain });

    expect(faults).toEqual(found);
  });
});
