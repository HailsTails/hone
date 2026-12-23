import type { GitCommitPort } from "../../application/ports/git-commit-port.ts";
import type {
  BaseFileText,
  CommitRecord,
  GitChangeHistoryPort,
  GitChangeQuery,
  GitContentQuery,
  GitHistoryPort,
  GitPort,
  GitPrePushPort,
  GitPrePushQuery,
  GitPathChangeQuery,
  GitPrePushResult,
  GitTreePort,
} from "../../application/ports/git-port.ts";
import { LINE_BREAK } from "../../domain/line-break.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import type { EntryNotInGit } from "../../domain/repository/entry-not-in-git.ts";
import type { GitFailure } from "../../domain/repository/git-failure.ts";
import type { GitFault } from "../../domain/repository/git-fault.ts";
import type {
  AddedLine,
  HistoryCommit,
  HistoryDepth,
} from "../../domain/repository/history-commit.ts";
import type { MergeBaseFailure } from "../../domain/repository/merge-base-failure.ts";
import type { PushRefusal } from "../../domain/repository/push-refusal.ts";
import type { RenamedPath, RenamedPaths } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import {
  createDefaultExecutionPort,
  type ExecutionPolicy,
  type ExecutionPort,
} from "../node/process/execution-port.ts";
import { mapPatchToAddedLines } from "./added-lines.ts";
import { commitSchema } from "./commit.ts";
import { mapExecutionFailureToFault } from "./git-execution-fault.ts";
import { RENAME_STATUS, mapLogToHistoryCommits } from "./history-listing.ts";

export type GitEnvironment = Readonly<Record<string, string | undefined>>;

export type GitRun =
  | {
      readonly outcome: "exited";
      readonly status: number;
      readonly stdout: string;
      readonly stderr: string;
    }
  | { readonly outcome: "errored"; readonly fault: GitFault };

export type GitSpawnRequest = {
  readonly file: string;
  readonly arguments: readonly string[];
  readonly maxBuffer: number;
  readonly environment: GitEnvironment;
};

export type GitSpawn = (request: GitSpawnRequest) => GitRun;

const REPOSITORY_LOCATION_VARIABLES: readonly string[] = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_NAMESPACE",
  "GIT_PREFIX",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_SHALLOW_FILE",
  "GIT_GRAFT_FILE",
];

const LARGEST_GIT_OUTPUT_BYTES = 256 * 1024 * 1024;

const SUCCESSFUL_EXIT_STATUS = 0;

const NO_MERGE_BASE_EXIT_STATUS = 1;

export const createEnvironmentOutsideRepository = (request: {
  readonly ambientEnvironment: GitEnvironment;
}): GitEnvironment =>
  Object.fromEntries(
    Object.entries(request.ambientEnvironment).filter(
      ([name]) => !REPOSITORY_LOCATION_VARIABLES.includes(name),
    ),
  );

const GIT_VARIABLE_PREFIX = "GIT_";

export const createEnvironmentWithoutGitVariables = (request: {
  readonly ambientEnvironment: GitEnvironment;
}): GitEnvironment =>
  Object.fromEntries(
    Object.entries(request.ambientEnvironment).filter(
      ([name]) => !name.startsWith(GIT_VARIABLE_PREFIX),
    ),
  );

const GIT_EXECUTION_POLICY: ExecutionPolicy<"captured", "none"> = {
  executable: "git",
  environment: ({ ambient }) => createEnvironmentOutsideRepository({ ambientEnvironment: ambient }),
  timeoutMilliseconds: undefined,
  maximumOutputBytes: LARGEST_GIT_OUTPUT_BYTES,
  stdout: "captured",
  replyPipe: "none",
};

const INDEX_FILE_VARIABLE = "GIT_INDEX_FILE";

export const createGitExecutionPolicy = (options: {
  readonly indexFile?: string;
}): ExecutionPolicy<"captured", "none"> => ({
  ...GIT_EXECUTION_POLICY,
  environment: (request) => ({
    ...GIT_EXECUTION_POLICY.environment(request),
    ...(options.indexFile === undefined ? {} : { [INDEX_FILE_VARIABLE]: options.indexFile }),
  }),
});

export const createDefaultGitExecutionPort = (options: {
  readonly indexFile?: string;
}): ExecutionPort<"captured", "none"> =>
  createDefaultExecutionPort({ policy: createGitExecutionPolicy(options) });

const parsedRepoPaths = (request: {
  readonly listed: readonly string[];
}): Result<readonly RepoPath[], string> => {
  const parsed = request.listed.map((text) => ({ text, result: repoPathSchema.safeParse(text) }));
  const refused = parsed.find((entry) => !entry.result.success);
  if (refused !== undefined) {
    return { outcome: "failed", error: refused.text };
  }
  return {
    outcome: "ok",
    value: parsed.flatMap((entry) => (entry.result.success ? [entry.result.data] : [])),
  };
};

type GitInvocation = {
  readonly spawn: GitSpawn;
  readonly environment: GitEnvironment;
  readonly repoRoot: AbsolutePath;
  readonly gitArguments: readonly string[];
};

type GitRan = { readonly command: string; readonly run: GitRun };

type GitOutput = Result<{ readonly command: string; readonly stdout: string }, GitFailure>;

const runGit = (request: GitInvocation): GitRan => {
  const fullArguments = ["-C", request.repoRoot, ...request.gitArguments];
  return {
    command: `git ${fullArguments.join(" ")}`,
    run: request.spawn({
      file: "git",
      arguments: fullArguments,
      maxBuffer: LARGEST_GIT_OUTPUT_BYTES,
      environment: request.environment,
    }),
  };
};

const mapRanToOutput = (request: GitRan): GitOutput => {
  const { command, run } = request;
  if (run.outcome === "errored") {
    return {
      outcome: "failed",
      error: { kind: "git-failed", command, fault: run.fault },
    };
  }
  if (run.status !== SUCCESSFUL_EXIT_STATUS) {
    return {
      outcome: "failed",
      error: {
        kind: "git-failed",
        command,
        fault: { kind: "parser-text", parser: "git", text: run.stderr },
      },
    };
  }
  return { outcome: "ok", value: { command, stdout: run.stdout } };
};

const runGitForOutput = (request: GitInvocation): GitOutput => mapRanToOutput(runGit(request));

const readGitPaths = (request: {
  readonly spawn: GitSpawn;
  readonly environment: GitEnvironment;
  readonly repoRoot: AbsolutePath;
  readonly gitArguments: readonly string[];
}): Result<readonly RepoPath[], GitFailure> => {
  const output = runGitForOutput(request);
  if (output.outcome === "failed") {
    return output;
  }
  const parsedPaths = parsedRepoPaths({
    listed: output.value.stdout.split("\0").filter((text) => text.length > 0),
  });
  if (parsedPaths.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: output.value.command,
        fault: { kind: "path-not-a-repo-path", path: parsedPaths.error },
      },
    };
  }
  return parsedPaths;
};

type GitContext = {
  readonly spawn: GitSpawn;
  readonly environment: GitEnvironment;
  readonly repoRoot: AbsolutePath;
};

const UNTRACKED_FILES: readonly string[] = ["ls-files", "--others", "--exclude-standard", "-z"];

const mapNameToEntryNotInGit = (request: { readonly name: string }): EntryNotInGit => {
  const path = repoPathSchema.safeParse(request.name);
  return path.success ? { kind: "file", path: path.data } : { kind: "unheld", name: request.name };
};

const readEntriesNotInGit = (request: GitContext): Result<readonly EntryNotInGit[], GitFailure> => {
  const output = runGitForOutput({
    ...request,
    gitArguments: UNTRACKED_FILES,
  });
  return output.outcome === "failed"
    ? output
    : {
        outcome: "ok",
        value: output.value.stdout
          .split("\0")
          .filter((name) => name.length > 0)
          .map((name) => mapNameToEntryNotInGit({ name })),
      };
};

const readChangedPaths = (
  request: GitContext & GitChangeQuery,
): Result<readonly RepoPath[], GitFailure> => {
  const committed = readGitPaths({
    ...request,
    gitArguments: [
      "diff",
      "--name-only",
      "--relative",
      "-z",
      "--end-of-options",
      `${request.since}..HEAD`,
    ],
  });
  if (committed.outcome === "failed") {
    return committed;
  }
  const uncommitted = readGitPaths({
    ...request,
    gitArguments: ["diff", "--name-only", "--relative", "-z", "HEAD"],
  });
  if (uncommitted.outcome === "failed") {
    return uncommitted;
  }
  const untracked = readEntriesNotInGit(request);
  if (untracked.outcome === "failed") {
    return untracked;
  }
  const untrackedPaths = untracked.value.flatMap((entry) =>
    entry.kind === "file" ? [entry.path] : [],
  );
  return {
    outcome: "ok",
    value: [...new Set([...committed.value, ...uncommitted.value, ...untrackedPaths])],
  };
};

const mapOutputToCommit = (output: GitOutput): Result<Commit, GitFailure> => {
  if (output.outcome === "failed") {
    return output;
  }
  const commit = commitSchema.safeParse(output.value.stdout.trim());
  return commit.success
    ? { outcome: "ok", value: commit.data }
    : {
        outcome: "failed",
        error: {
          kind: "git-failed",
          command: output.value.command,
          fault: { kind: "commit-name-incomplete" },
        },
      };
};

const readCommitName = (request: GitInvocation): Result<Commit, GitFailure> =>
  mapOutputToCommit(runGitForOutput(request));

const readMergeBaseName = (request: GitInvocation): Result<Commit, MergeBaseFailure> => {
  const ran = runGit(request);
  const { run } = ran;
  return run.outcome === "exited" &&
    run.status === NO_MERGE_BASE_EXIT_STATUS &&
    run.stderr.trim() === ""
    ? { outcome: "failed", error: { kind: "no-merge-base" } }
    : mapOutputToCommit(mapRanToOutput(ran));
};

type PushRequest = GitContext & GitPrePushQuery;

const refusePush = (refusal: PushRefusal): GitPrePushResult => ({
  outcome: "failed",
  error: refusal,
});

const ZERO_OBJECT = /^0+$/;

const comparePushedTree = (request: PushRequest & { readonly head: string }): GitPrePushResult => {
  const indexed = runGitForOutput({ ...request, gitArguments: ["ls-files", "-v", "-z"] });
  if (indexed.outcome === "failed") return indexed;
  const unchecked = indexed.value.stdout.split("\0").find((entry) => /^[Sa-z] /u.test(entry));
  if (unchecked !== undefined) {
    return refusePush({
      kind: /^s /iu.test(unchecked) ? "tracked-file-skipped" : "tracked-file-assumed-unchanged",
      file: unchecked.slice(2),
    });
  }
  const changed = runGitForOutput({
    ...request,
    gitArguments: [
      "diff",
      "--name-only",
      "--relative",
      "-z",
      "--end-of-options",
      request.head,
      "--",
    ],
  });
  if (changed.outcome === "failed") return changed;
  if (changed.value.stdout.length > 0) {
    return refusePush({ kind: "tracked-files-changed" });
  }
  return { outcome: "ok", value: { kind: "check" } };
};

const resolvePushScope = (request: PushRequest): GitPrePushResult => {
  const rows = request.updates.split(LINE_BREAK).filter((line) => line.length > 0);
  if (rows.length === 0) return { outcome: "ok", value: { kind: "no-updates" } };
  const updates = rows.map((line) => line.split(" "));
  if (
    updates.some(
      ([localReference, localObject, remoteReference, remoteObject, additionalField]) =>
        !localReference ||
        !remoteReference ||
        localObject === undefined ||
        remoteObject === undefined ||
        additionalField !== undefined ||
        !commitSchema.safeParse(localObject).success ||
        !commitSchema.safeParse(remoteObject).success,
    )
  ) {
    return refusePush({ kind: "pushed-refs-unreadable" });
  }
  const pushed = updates.filter(([, localObject]) => !ZERO_OBJECT.test(localObject));
  if (pushed.length === 0) return { outcome: "ok", value: { kind: "deletions-only" } };
  const resolved = runGitForOutput({
    ...request,
    gitArguments: ["rev-parse", "--verify", "--end-of-options", "HEAD^{commit}"],
  });
  if (resolved.outcome === "failed") return resolved;
  const head = resolved.value.stdout.trim();
  const other = pushed.find(([, localObject]) => localObject !== head);
  return other === undefined
    ? comparePushedTree({ ...request, head })
    : refusePush({ kind: "pushed-ref-not-checked-out", ref: other[0] });
};

const readFileTextInBase = (
  request: GitContext & GitContentQuery,
): Result<BaseFileText, GitFailure> => {
  const listed = readGitPaths({
    ...request,
    gitArguments: [
      "ls-tree",
      "-z",
      "--name-only",
      "--end-of-options",
      request.commit,
      request.file,
    ],
  });
  if (listed.outcome === "failed") {
    return listed;
  }
  if (!listed.value.includes(request.file)) {
    return { outcome: "ok", value: { presence: "absent-from-base" } };
  }
  const blob = runGitForOutput({
    ...request,
    gitArguments: ["cat-file", "blob", "--end-of-options", `${request.commit}:./${request.file}`],
  });
  if (blob.outcome === "failed") {
    return blob;
  }
  return { outcome: "ok", value: { presence: "present-in-base", text: blob.value.stdout } };
};

const NAME_STATUS_ENTRY =
  /(?<pairedStatus>[RC]\d*)\0(?<from>[^\0]+)\0(?<to>[^\0]+)\0|(?![RC])[A-Z]\d*\0[^\0]+\0/gy;

const UNCHANGED_RENAME_STATUS = "R100";

type ListedRename = {
  readonly from: string;
  readonly to: string;
  readonly content: RenamedPath["content"];
};

const listedRenamesOf = (request: {
  readonly stdout: string;
}): Result<readonly ListedRename[], "incomplete"> => {
  const entries = [...request.stdout.matchAll(NAME_STATUS_ENTRY)];
  const consumed = entries.reduce((length, entry) => length + entry[0].length, 0);
  if (consumed !== request.stdout.length) {
    return { outcome: "failed", error: "incomplete" };
  }
  return {
    outcome: "ok",
    value: entries.flatMap(({ groups }): readonly ListedRename[] =>
      groups?.pairedStatus !== undefined &&
      RENAME_STATUS.test(groups.pairedStatus) &&
      groups.from !== undefined &&
      groups.to !== undefined
        ? [
            {
              from: groups.from,
              to: groups.to,
              content: groups.pairedStatus === UNCHANGED_RENAME_STATUS ? "unchanged" : "edited",
            },
          ]
        : [],
    ),
  };
};

const basePathByHeadPathOf = (request: {
  readonly rename: ListedRename;
}): Result<readonly [RepoPath, RenamedPath], string> => {
  const from = repoPathSchema.safeParse(request.rename.from);
  if (!from.success) {
    return { outcome: "failed", error: request.rename.from };
  }
  const to = repoPathSchema.safeParse(request.rename.to);
  return to.success
    ? {
        outcome: "ok",
        value: [to.data, { basePath: from.data, content: request.rename.content }],
      }
    : { outcome: "failed", error: request.rename.to };
};

const readRenamedPaths = (
  request: GitContext & GitChangeQuery,
): Result<RenamedPaths, GitFailure> => {
  const output = runGitForOutput({
    ...request,
    gitArguments: [
      "diff",
      "--name-status",
      "--relative",
      "-M",
      "-z",
      "--end-of-options",
      request.since,
    ],
  });
  if (output.outcome === "failed") {
    return output;
  }
  const { command } = output.value;
  const listed = listedRenamesOf({ stdout: output.value.stdout });
  if (listed.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "git-failed",
        command,
        fault: { kind: "rename-listing-incomplete" },
      },
    };
  }
  const parsed = listed.value.map((rename) => basePathByHeadPathOf({ rename }));
  const refused = parsed.find((rename) => rename.outcome === "failed");
  if (refused !== undefined && refused.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "git-failed",
        command,
        fault: { kind: "path-not-a-repo-path", path: refused.error },
      },
    };
  }
  return {
    outcome: "ok",
    value: new Map(
      parsed.flatMap((rename): readonly (readonly [RepoPath, RenamedPath])[] =>
        rename.outcome === "ok" ? [rename.value] : [],
      ),
    ),
  };
};

export const createGitPort = (options: {
  readonly spawn: GitSpawn;
  readonly ambientEnvironment: GitEnvironment;
}): GitPort => {
  const environment = createEnvironmentOutsideRepository({
    ambientEnvironment: options.ambientEnvironment,
  });
  return {
    trackedPaths: (request) =>
      readGitPaths({
        spawn: options.spawn,
        environment,
        repoRoot: request.repoRoot,
        gitArguments: ["ls-files", "-z"],
      }),
    entriesNotInGit: (request) =>
      readEntriesNotInGit({ ...request, spawn: options.spawn, environment }),
    changedSince: (request) => readChangedPaths({ ...request, spawn: options.spawn, environment }),
    textInBase: (request) => readFileTextInBase({ ...request, spawn: options.spawn, environment }),
    renamedSince: (request) => readRenamedPaths({ ...request, spawn: options.spawn, environment }),
  };
};

export const createGitCommitPort = (options: {
  readonly spawn: GitSpawn;
  readonly ambientEnvironment: GitEnvironment;
}): GitCommitPort => {
  const environment = createEnvironmentOutsideRepository({
    ambientEnvironment: options.ambientEnvironment,
  });
  return {
    readCommit: (request) =>
      readCommitName({
        spawn: options.spawn,
        environment,
        repoRoot: request.repoRoot,
        gitArguments: ["rev-parse", "--verify", "--end-of-options", `${request.revision}^{commit}`],
      }),
    readMergeBase: (request) =>
      readMergeBaseName({
        spawn: options.spawn,
        environment,
        repoRoot: request.repoRoot,
        gitArguments: ["merge-base", "--end-of-options", request.commit, "HEAD"],
      }),
  };
};

export const createGitPrePushPort = (options: {
  readonly spawn: GitSpawn;
  readonly ambientEnvironment: GitEnvironment;
}): GitPrePushPort => {
  const environment = createEnvironmentOutsideRepository({
    ambientEnvironment: options.ambientEnvironment,
  });
  return {
    resolveScope: (request) => resolvePushScope({ ...request, spawn: options.spawn, environment }),
  };
};

const TRAILING_LINE_BREAKS = /\n+$/;

const gitListing = (
  request: GitContext & { readonly gitArguments: readonly string[]; readonly separator: string },
): Result<readonly string[], GitFailure> => {
  const output = runGitForOutput(request);
  if (output.outcome === "failed") {
    return output;
  }
  return {
    outcome: "ok",
    value: output.value.stdout
      .split(request.separator)
      .map((entry) => entry.replace(TRAILING_LINE_BREAKS, ""))
      .filter((entry) => entry.length > 0),
  };
};

const PARENT_SEPARATOR = " ";

const ENTRY_LINE_SEPARATOR = "\n";

const commitRecordOf = (request: { readonly entry: string }): CommitRecord => {
  const [parents, ...messageLines] = request.entry.split(ENTRY_LINE_SEPARATOR);
  return {
    parentCount: parents.split(PARENT_SEPARATOR).filter((parent) => parent.length > 0).length,
    message: messageLines.join(ENTRY_LINE_SEPARATOR),
  };
};

const commitsAfterRevision = (
  request: GitContext & { readonly revision: string },
): Result<readonly CommitRecord[], GitFailure> => {
  const entries = gitListing({
    ...request,
    gitArguments: [
      "log",
      "--reverse",
      "-z",
      "--format=%P%n%B",
      "--end-of-options",
      `${request.revision}..HEAD`,
    ],
    separator: "\0",
  });
  return entries.outcome === "failed"
    ? entries
    : { outcome: "ok", value: entries.value.map((entry) => commitRecordOf({ entry })) };
};

export const createGitTreePort = (options: {
  readonly spawn: GitSpawn;
  readonly ambientEnvironment: GitEnvironment;
}): GitTreePort => {
  const environment = createEnvironmentOutsideRepository({
    ambientEnvironment: options.ambientEnvironment,
  });
  return {
    pathsAt: (request) =>
      readGitPaths({
        spawn: options.spawn,
        environment,
        repoRoot: request.repoRoot,
        gitArguments: ["ls-tree", "-r", "-z", "--name-only", "--end-of-options", request.commit],
      }),
  };
};

export const createGitHistoryPort = (options: {
  readonly spawn: GitSpawn;
  readonly ambientEnvironment: GitEnvironment;
}): GitHistoryPort => {
  const environment = createEnvironmentOutsideRepository({
    ambientEnvironment: options.ambientEnvironment,
  });
  return {
    mergedTags: (request) =>
      gitListing({
        spawn: options.spawn,
        environment,
        repoRoot: request.repoRoot,
        gitArguments: ["tag", "--list", "--merged", "HEAD", request.pattern],
        separator: "\n",
      }),
    commitsAfter: (request) =>
      commitsAfterRevision({
        spawn: options.spawn,
        environment,
        repoRoot: request.repoRoot,
        revision: request.revision,
      }),
  };
};

const SHALLOW_ANSWER = "true";

const COMPLETE_ANSWER = "false";

const readHistoryDepth = (request: GitContext): Result<HistoryDepth, GitFailure> => {
  const output = runGitForOutput({
    ...request,
    gitArguments: ["rev-parse", "--is-shallow-repository"],
  });
  if (output.outcome === "failed") {
    return output;
  }
  const answer = output.value.stdout.trim();
  if (answer === SHALLOW_ANSWER) {
    return { outcome: "ok", value: "shallow" };
  }
  return answer === COMPLETE_ANSWER
    ? { outcome: "ok", value: "complete" }
    : {
        outcome: "failed",
        error: {
          kind: "git-failed",
          command: output.value.command,
          fault: { kind: "shallow-answer-unknown", answer },
        },
      };
};

const readHistoryCommits = (request: GitContext): Result<readonly HistoryCommit[], GitFailure> => {
  const output = runGitForOutput({
    ...request,
    gitArguments: [
      "log",
      "-z",
      "--name-status",
      "-M",
      "--relative",
      "--format=commit %H",
      "--end-of-options",
      "HEAD",
    ],
  });
  if (output.outcome === "failed") {
    return output;
  }
  const commits = mapLogToHistoryCommits({ stdout: output.value.stdout });
  return commits.outcome === "ok"
    ? commits
    : {
        outcome: "failed",
        error: { kind: "git-failed", command: output.value.command, fault: commits.error },
      };
};

const LITERAL_PATHSPEC = ":(literal)";

const readChangeAddedLines = (
  request: GitContext & GitPathChangeQuery,
): Result<readonly AddedLine[], GitFailure> => {
  const paths =
    request.change.kind === "renamed"
      ? [request.change.from, request.change.to]
      : [request.change.path];
  const output = runGitForOutput({
    ...request,
    gitArguments: [
      "show",
      "--format=",
      "--no-color",
      "--no-ext-diff",
      "--unified=0",
      "--inter-hunk-context=0",
      "-M",
      "--relative",
      "--end-of-options",
      request.commit,
      "--",
      ...paths.map((path) => `${LITERAL_PATHSPEC}${path}`),
    ],
  });
  return output.outcome === "failed"
    ? output
    : { outcome: "ok", value: mapPatchToAddedLines({ stdout: output.value.stdout }) };
};

export const createGitChangeHistoryPort = (options: {
  readonly spawn: GitSpawn;
  readonly ambientEnvironment: GitEnvironment;
}): GitChangeHistoryPort => {
  const environment = createEnvironmentOutsideRepository({
    ambientEnvironment: options.ambientEnvironment,
  });
  return {
    readDepth: (request) =>
      readHistoryDepth({ spawn: options.spawn, environment, repoRoot: request.repoRoot }),
    readCommits: (request) =>
      readHistoryCommits({ spawn: options.spawn, environment, repoRoot: request.repoRoot }),
    readAddedLines: (request) =>
      readChangeAddedLines({ ...request, spawn: options.spawn, environment }),
  };
};

const createDefaultGitSpawn = (): GitSpawn => {
  const execution = createDefaultExecutionPort({ policy: GIT_EXECUTION_POLICY });
  return (request) => {
    const executed = execution.run({ arguments: request.arguments });
    if (executed.outcome === "failed") {
      return {
        outcome: "errored",
        fault: mapExecutionFailureToFault({ failure: executed.error }),
      };
    }
    const { status, stdout, stderr } = executed.value;
    return { outcome: "exited", status, stdout, stderr };
  };
};

export const createDefaultGitPort = (): GitPort =>
  createGitPort({ spawn: createDefaultGitSpawn(), ambientEnvironment: {} });

export const createDefaultGitCommitPort = (): GitCommitPort =>
  createGitCommitPort({ spawn: createDefaultGitSpawn(), ambientEnvironment: {} });

export const createDefaultGitPrePushPort = (): GitPrePushPort =>
  createGitPrePushPort({ spawn: createDefaultGitSpawn(), ambientEnvironment: {} });

export const createDefaultGitTreePort = (): GitTreePort =>
  createGitTreePort({ spawn: createDefaultGitSpawn(), ambientEnvironment: {} });

export const createDefaultGitHistoryPort = (): GitHistoryPort =>
  createGitHistoryPort({ spawn: createDefaultGitSpawn(), ambientEnvironment: {} });

export const createDefaultGitChangeHistoryPort = (): GitChangeHistoryPort =>
  createGitChangeHistoryPort({ spawn: createDefaultGitSpawn(), ambientEnvironment: {} });
