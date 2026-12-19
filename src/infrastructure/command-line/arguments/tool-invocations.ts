import type { PathPort } from "../../../application/ports/host/path-port.ts";
import {
  type BaseRequest,
  mapRemoteToDefaultBranch,
} from "../../../domain/repository/base-request.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { ForfeitureAssessment } from "../../../domain/settings/assessment.ts";
import {
  BASE_REVISION_OPTION,
  FORFEITURE_OPTION,
  REPO_OPTION,
  TARGET_OPTION,
} from "./command-line.ts";
import { readRepoArgument } from "./repo-argument.ts";
import { PRUNE_DEBT_SUBCOMMAND } from "./subcommand-names.ts";

export type RemedyInvocation = "installed-hone" | "hone-checkout";

export type RemedyLocation = {
  readonly invocation: RemedyInvocation;
  readonly repo: string;
};

type RemedySubcommand = "project" | "upgrade" | typeof PRUNE_DEBT_SUBCOMMAND;

const SHELL_SAFE_WORD = /^[\w./@:+-]+$/;

const SHELL_DOUBLE_QUOTED_WORD = /^[^"\\$`!\r\n]*$/;

const quoteShellWord = (word: string): string => {
  if (SHELL_SAFE_WORD.test(word)) return word;
  if (SHELL_DOUBLE_QUOTED_WORD.test(word)) return `"${word}"`;
  return `'${word.replaceAll("'", "'\"'\"'")}'`;
};

const optionWords = (request: {
  readonly name: string;
  readonly value: string | undefined;
}): readonly string[] =>
  request.value === undefined ? [] : [request.name, quoteShellWord(request.value)];

const mapBaseRequestToOptionWords = (request: {
  readonly base: BaseRequest;
}): readonly string[] => {
  const { base } = request;
  switch (base.kind) {
    case "target":
      return optionWords({ name: TARGET_OPTION.name, value: base.target });
    case "default-branch":
      return optionWords({ name: TARGET_OPTION.name, value: mapRemoteToDefaultBranch(base) });
    case "commit":
      return optionWords({ name: BASE_REVISION_OPTION.name, value: base.revision });
    case "none":
      return [];
  }
};

export const createRemedyLocation = (request: {
  readonly path: Pick<PathPort, "relative">;
  readonly repo: string;
  readonly invocation: RemedyInvocation;
}): RemedyLocation => {
  const relative = request.path.relative({ from: ".", to: request.repo });
  const repo = relative.relation === "within-root" ? relative.path || "." : request.repo;
  return { invocation: request.invocation, repo: repo.startsWith("-") ? `./${repo}` : repo };
};

const createRemedyWords = (
  request: RemedyLocation & {
    readonly subcommand: RemedySubcommand;
  },
): readonly string[] => {
  const { invocation, repo, subcommand } = request;
  if (invocation === "hone-checkout" && repo === "." && subcommand !== "upgrade") {
    return ["corepack", "pnpm", "run", subcommand];
  }
  const entry =
    invocation === "installed-hone"
      ? ["npm", "exec", "--no", "--", TOOL_IDENTITY.command]
      : ["node", "src/hone.ts"];
  return [...entry, subcommand, REPO_OPTION.name, quoteShellWord(repo)];
};

export const createRepositoryCommand = (
  request: RemedyLocation & {
    readonly subcommand: "project" | "upgrade";
  },
): string => createRemedyWords(request).join(" ");

export const createUpgradeRemedy = (request: {
  readonly path: Pick<PathPort, "relative">;
  readonly invocation: RemedyInvocation;
  readonly arguments: readonly string[];
}): string | undefined => {
  const repo = readRepoArgument(request);
  return repo === undefined
    ? undefined
    : createRepositoryCommand({
        ...createRemedyLocation({ path: request.path, invocation: request.invocation, repo }),
        subcommand: "upgrade",
      });
};

export const createPruneCommand = (
  request: RemedyLocation & {
    readonly base: BaseRequest;
    readonly forfeiture: ForfeitureAssessment | undefined;
  },
): string =>
  [
    ...createRemedyWords({ ...request, subcommand: PRUNE_DEBT_SUBCOMMAND }),
    ...mapBaseRequestToOptionWords(request),
    ...optionWords({ name: FORFEITURE_OPTION.name, value: request.forfeiture }),
  ].join(" ");
