import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import {
  type BaseRequest,
  mapRemoteToDefaultBranch,
} from "../../../domain/repository/base-request.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { ForfeitureAssessment } from "../../../domain/settings/assessment.ts";
import type { InstallRootUnresolvable } from "../installation/install-root.ts";
import {
  BASE_REVISION_OPTION,
  FORFEITURE_OPTION,
  REPO_OPTION,
  type Subcommand,
  TARGET_OPTION,
} from "./command-line.ts";
import { PRUNE_DEBT_SUBCOMMAND } from "./subcommand-names.ts";

type InvocationRequest = {
  readonly path: PathPort;
  readonly moduleUrl: string;
  readonly repoRoot: AbsolutePath;
};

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

const toolInvocationOf = (
  request: InvocationRequest & {
    readonly subcommand: Subcommand;
    readonly options: readonly string[];
  },
): Result<string, InstallRootUnresolvable> => {
  const entry = request.path.fromFileUrl({ url: request.moduleUrl });
  if (entry.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "install-root-unresolvable",
        url: entry.error.url,
        detail: entry.error.detail,
      },
    };
  }
  return {
    outcome: "ok",
    value: [
      "node",
      shellWord({ path: entry.value }),
      request.subcommand,
      REPO_OPTION.name,
      shellWord({ path: request.repoRoot }),
      ...request.options,
    ].join(" "),
  };
};

export const projectCommandOf = (
  request: InvocationRequest,
): Result<string, InstallRootUnresolvable> =>
  toolInvocationOf({ ...request, subcommand: "project", options: [] });

export const upgradeInvocationOf = (
  request: InvocationRequest,
): Result<string, InstallRootUnresolvable> =>
  toolInvocationOf({ ...request, subcommand: "upgrade", options: [] });

export const createPruneCommand = (request: {
  readonly base: BaseRequest;
  readonly forfeiture: ForfeitureAssessment | undefined;
}): string =>
  [
    TOOL_IDENTITY.command,
    PRUNE_DEBT_SUBCOMMAND,
    REPO_OPTION.name,
    ".",
    ...mapBaseRequestToOptionWords(request),
    ...optionWords({ name: FORFEITURE_OPTION.name, value: request.forfeiture }),
  ].join(" ");
