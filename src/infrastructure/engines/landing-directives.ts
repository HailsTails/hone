import type {
  LandingDirectivesPort,
  LandingDirectivesRequest,
} from "../../application/ports/engine/landing-directives-port.ts";
import type { RunnerInvalid } from "../../application/ports/engine/runner-location.ts";
import type { GitPort } from "../../application/ports/git-port.ts";
import { filterFileWideExceptions } from "../../domain/records/answering/file-wide-exceptions.ts";
import { mapPairToKey } from "../../domain/records/answering/finding-counts.ts";
import type { LandingEscape, LandingPair } from "../../domain/records/answering/landing-escapes.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { CheckNativeException } from "../../domain/runner/check-observations.ts";
import { mapLandingToOxlintDirectives } from "./oxlint/runner/projection/landing-directives.ts";
import type {
  LandingReaders,
  ReadLintLanding,
  ReadTypeLanding,
} from "./protocol/landing/landing-readers.ts";
import type { RunnerFailed } from "./protocol/runner-module/runner-outcome.ts";

type PresentFile = {
  readonly read: "present";
  readonly pairs: readonly LandingPair[];
  readonly file: RepoPath;
  readonly text: string;
};

type LandingFile =
  | PresentFile
  | { readonly read: "absent" }
  | { readonly read: "unread"; readonly pairs: readonly LandingPair[] };

type LoadedReaders = {
  readonly walker: ReadTypeLanding;
  readonly eslint: ReadLintLanding | undefined;
};

type FileRequest = Omit<LandingDirectivesRequest, "pairs"> & {
  readonly readers: LoadedReaders;
  readonly landing: PresentFile;
};

const mapPairsToUnread = (pairs: readonly LandingPair[]): readonly LandingEscape[] =>
  pairs.map(({ check, file, ruleSet }) => ({ check, file, ruleSet, landing: "unread" }));

const readLandingFile = (
  request: Pick<Parameters<LandingDirectivesPort["read"]>[0], "repoRoot" | "commit"> & {
    readonly git: Pick<GitPort, "textInBase">;
    readonly file: RepoPath;
    readonly landingFile: RepoPath;
    readonly pairs: readonly LandingPair[];
  },
): LandingFile => {
  const { file, pairs } = request;
  const text = request.git.textInBase({
    repoRoot: request.repoRoot,
    commit: request.commit,
    file: request.landingFile,
  });
  if (text.outcome === "failed") return { read: "unread", pairs };
  return text.value.presence === "absent-from-base"
    ? { read: "absent" }
    : { read: "present", pairs, file, text: text.value.text };
};

const mapFileToExceptions = (
  request: FileRequest,
): Result<readonly CheckNativeException[], "unread"> => {
  const { readers, landing, bindings } = request;
  const typed = readers.walker({ file: landing.file, text: landing.text });
  if (typed.outcome === "failed") return typed;
  const { comments, exceptions } = typed.value;
  const linted: Result<readonly CheckNativeException[], "unread"> =
    readers.eslint === undefined
      ? { outcome: "ok", value: [] }
      : readers.eslint({ ...request, file: landing.file, comments });
  const oxlint = mapLandingToOxlintDirectives({ file: landing.file, comments, bindings });
  if (linted.outcome === "failed" || oxlint.outcome === "failed") {
    return { outcome: "failed", error: "unread" };
  }
  return { outcome: "ok", value: [...exceptions, ...linted.value, ...oxlint.value] };
};

const mapFileToEscapes = (request: FileRequest): readonly LandingEscape[] => {
  const exceptions = mapFileToExceptions(request);
  if (exceptions.outcome === "failed") return mapPairsToUnread(request.landing.pairs);
  const fileWide = new Set(filterFileWideExceptions(exceptions.value).map(mapPairToKey));
  return request.landing.pairs
    .filter((pair) => fileWide.has(mapPairToKey(pair)))
    .map(({ check, file, ruleSet }) => ({ check, file, ruleSet, landing: "file-wide" }));
};

const loadReaders = async (request: {
  readonly readers: LandingReaders;
  readonly bindings: LandingDirectivesRequest["bindings"];
}): Promise<Result<LoadedReaders, RunnerInvalid | RunnerFailed>> => {
  const walker = await request.readers.loadWalker({ bindings: request.bindings });
  if (walker.outcome === "failed") return walker;
  if (!request.bindings.some(({ engine }) => engine === "eslint")) {
    return { outcome: "ok", value: { walker: walker.value, eslint: undefined } };
  }
  const eslint = await request.readers.loadEslint();
  return eslint.outcome === "failed"
    ? eslint
    : { outcome: "ok", value: { walker: walker.value, eslint: eslint.value } };
};

export const createLandingDirectivesPort = (ports: {
  readonly git: Pick<GitPort, "textInBase">;
  readonly readers: LandingReaders;
}): LandingDirectivesPort => ({
  read: async (request) => {
    const landingFiles = new Map(request.pairs.map(({ file, landingFile }) => [file, landingFile]));
    const files = [...landingFiles].map(([file, landingFile]) =>
      readLandingFile({
        ...request,
        git: ports.git,
        file,
        landingFile,
        pairs: request.pairs.filter((pair) => pair.file === file),
      }),
    );
    const unread = files.flatMap((landing) =>
      landing.read === "unread" ? mapPairsToUnread(landing.pairs) : [],
    );
    const present = files.flatMap((landing) => (landing.read === "present" ? [landing] : []));
    if (present.length === 0) return unread;
    const readers = await loadReaders({ readers: ports.readers, bindings: request.bindings });
    return [
      ...unread,
      ...present.flatMap((landing) =>
        readers.outcome === "failed"
          ? mapPairsToUnread(landing.pairs)
          : mapFileToEscapes({ ...request, readers: readers.value, landing }),
      ),
    ];
  },
});
