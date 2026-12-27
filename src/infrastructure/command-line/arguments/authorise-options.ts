import type { AuthoriseRequest } from "../../../application/ports/authorising.ts";
import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import type { Why } from "../../../domain/records/why-chain.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { type OwnedName, ownedNameOf } from "../../../domain/rule-set/rule-set-identity.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { createArgumentsInvalid } from "./argument-problem.ts";
import {
  AUTHORISE_OPTIONS,
  AUTHORISE_SUBCOMMAND,
  type AuthoriseOptionName,
} from "./command-line.ts";

export type OptionValues = ReadonlyMap<string, readonly string[]>;

type Read<Value> = Result<Value, CommandLineFailure>;

type Reading = { readonly values: OptionValues };

const readOnce = (request: Reading & { readonly option: AuthoriseOptionName }): Read<string> => {
  const option = AUTHORISE_OPTIONS[request.option];
  const [only, ...rest] = request.values.get(option.name) ?? [];
  if (only === undefined) {
    return createArgumentsInvalid({
      problem: { kind: "option-required", subcommand: AUTHORISE_SUBCOMMAND, option },
    });
  }
  return rest.length > 0
    ? createArgumentsInvalid({ problem: { kind: "option-repeated", option } })
    : { outcome: "ok", value: only };
};

const readWhys = (request: Reading): Read<readonly Why[]> => {
  const questions = request.values.get(AUTHORISE_OPTIONS.why.name) ?? [];
  const answers = request.values.get(AUTHORISE_OPTIONS.because.name) ?? [];
  const evidence = request.values.get(AUTHORISE_OPTIONS.evidence.name) ?? [];
  const whys = questions.flatMap((why, position) => {
    const because = answers[position];
    const proof = evidence[position];
    return because === undefined || proof === undefined ? [] : [{ why, because, evidence: proof }];
  });
  if (
    whys.length !== questions.length ||
    answers.length !== questions.length ||
    evidence.length !== questions.length
  ) {
    return createArgumentsInvalid({ problem: { kind: "whys-unpaired" } });
  }
  return { outcome: "ok", value: whys };
};

type Specified = Pick<AuthoriseRequest, "outsideParty" | "targetType" | "pattern">;

const readOptional = (request: Reading & { readonly option: keyof Specified }): Read<Specified> => {
  const option = AUTHORISE_OPTIONS[request.option];
  const [only, ...rest] = request.values.get(option.name) ?? [];
  if (rest.length > 0) {
    return createArgumentsInvalid({ problem: { kind: "option-repeated", option } });
  }
  return { outcome: "ok", value: only === undefined ? {} : { [request.option]: only } };
};

const readFlaggedNames = (request: Reading): Pick<AuthoriseRequest, "flaggedNames"> => {
  const [first, ...rest] = request.values.get(AUTHORISE_OPTIONS.flaggedName.name) ?? [];
  return first === undefined ? {} : { flaggedNames: [first, ...rest] };
};

const readFilePath = (request: Reading): Read<RepoPath> => {
  const given = readOnce({ ...request, option: "file" });
  if (given.outcome === "failed") {
    return given;
  }
  const file = repoPathSchema.safeParse(given.value);
  return file.success
    ? { outcome: "ok", value: file.data }
    : createArgumentsInvalid({
        problem: { kind: "file-invalid", given: given.value },
      });
};

type Site = Pick<AuthoriseRequest, "answers" | "case" | "owes" | "owner">;

type Root = Pick<AuthoriseRequest, "rootCause" | "rootEvidence" | "readback">;

const readAnswers = (request: Reading): Read<OwnedName> => {
  const given = readOnce({ ...request, option: "answers" });
  if (given.outcome === "failed") {
    return given;
  }
  const owned = ownedNameOf({ text: given.value });
  return owned === "not-an-owned-name"
    ? createArgumentsInvalid({ problem: { kind: "answers-unowned", given: given.value } })
    : { outcome: "ok", value: owned };
};

const readSite = (request: Reading): Read<Site> => {
  const answers = readAnswers(request);
  const caseName = readOnce({ ...request, option: "case" });
  const owes = readOnce({ ...request, option: "owes" });
  const owner = readOnce({ ...request, option: "owner" });
  if (answers.outcome === "failed") {
    return answers;
  }
  if (caseName.outcome === "failed") {
    return caseName;
  }
  if (owes.outcome === "failed") {
    return owes;
  }
  return owner.outcome === "failed"
    ? owner
    : {
        outcome: "ok",
        value: {
          answers: answers.value,
          case: caseName.value,
          owes: owes.value,
          owner: owner.value,
        },
      };
};

const readRoot = (request: Reading): Read<Root> => {
  const rootCause = readOnce({ ...request, option: "rootCause" });
  const rootEvidence = readOnce({ ...request, option: "rootEvidence" });
  const readback = readOnce({ ...request, option: "readback" });
  if (rootCause.outcome === "failed") {
    return rootCause;
  }
  if (rootEvidence.outcome === "failed") {
    return rootEvidence;
  }
  return readback.outcome === "failed"
    ? readback
    : {
        outcome: "ok",
        value: {
          rootCause: rootCause.value,
          rootEvidence: rootEvidence.value,
          readback: readback.value,
        },
      };
};

export const readAuthoriseRequest = (request: Reading): Read<AuthoriseRequest> => {
  const site = readSite(request);
  const file = readFilePath(request);
  const outsideParty = readOptional({ ...request, option: "outsideParty" });
  const targetType = readOptional({ ...request, option: "targetType" });
  const pattern = readOptional({ ...request, option: "pattern" });
  const root = readRoot(request);
  const whys = readWhys(request);
  if (site.outcome === "failed") {
    return site;
  }
  if (file.outcome === "failed") {
    return file;
  }
  if (outsideParty.outcome === "failed") {
    return outsideParty;
  }
  if (targetType.outcome === "failed") {
    return targetType;
  }
  if (pattern.outcome === "failed") {
    return pattern;
  }
  if (root.outcome === "failed") {
    return root;
  }
  return whys.outcome === "failed"
    ? whys
    : {
        outcome: "ok",
        value: {
          ...site.value,
          ...root.value,
          ...outsideParty.value,
          ...targetType.value,
          ...pattern.value,
          ...readFlaggedNames(request),
          file: file.value,
          whys: whys.value,
        },
      };
};
