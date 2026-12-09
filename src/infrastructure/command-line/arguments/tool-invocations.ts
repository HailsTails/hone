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
import { PRUNE_DEBT_SUBCOMMAND } from "./subcommand-names.ts";

const SHELL_SAFE_WORD = /^[\w./@:+-]+$/;

const shellWord = (request: { readonly path: string }): string => {
  const forwardSlashed = request.path.replaceAll("\\", "/");
  return SHELL_SAFE_WORD.test(forwardSlashed) ? forwardSlashed : `"${forwardSlashed}"`;
};

const optionWords = (request: {
  readonly name: string;
  readonly value: string | undefined;
}): readonly string[] =>
  request.value === undefined ? [] : [request.name, shellWord({ path: request.value })];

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

const createRepositoryCommand = (request: {
  readonly subcommand: "project" | "upgrade" | typeof PRUNE_DEBT_SUBCOMMAND;
  readonly options: readonly string[];
}): string =>
  [
    "npm",
    "exec",
    "--no",
    "--",
    TOOL_IDENTITY.command,
    request.subcommand,
    REPO_OPTION.name,
    ".",
    ...request.options,
  ].join(" ");

export const PROJECT_REMEDY_COMMAND = createRepositoryCommand({
  subcommand: "project",
  options: [],
});

export const UPGRADE_REMEDY_COMMAND = createRepositoryCommand({
  subcommand: "upgrade",
  options: [],
});

export const createPruneCommand = (request: {
  readonly base: BaseRequest;
  readonly forfeiture: ForfeitureAssessment | undefined;
}): string =>
  createRepositoryCommand({
    subcommand: PRUNE_DEBT_SUBCOMMAND,
    options: [
      ...mapBaseRequestToOptionWords(request),
      ...optionWords({ name: FORFEITURE_OPTION.name, value: request.forfeiture }),
    ],
  });
