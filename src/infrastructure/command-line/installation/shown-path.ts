import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { ShownPathOfRepository } from "../../../application/ports/installation/shown-path-of.ts";
import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { type PackageLink, packageLinkOf } from "./package-link.ts";

type ShownRequest = {
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath | undefined;
  readonly link: PackageLink;
};

const NATIVE_SEPARATOR = "\\";

const SHOWN_SEPARATOR = "/";

const PARENT_FOLDER = "..";

const insidePackage = (request: { readonly within: string }): "inside" | "outside" =>
  request.within === PARENT_FOLDER ||
  request.within.startsWith(`${PARENT_FOLDER}${SHOWN_SEPARATOR}`)
    ? "outside"
    : "inside";

const throughLink = (request: ShownRequest & { readonly target: string }): string => {
  if (request.link.kind === "unlinked") {
    return request.target;
  }
  const location = request.path.relative({ from: request.link.installRoot, to: request.target });
  return location.relation === "within-root" &&
    insidePackage({ within: location.path }) === "inside"
    ? request.path.join({ segments: [request.link.linkRoot, location.path] })
    : request.target;
};

export const shownPathOf = (request: ShownRequest & { readonly target: string }): string => {
  const target = throughLink(request);
  const location =
    request.repoRoot === undefined
      ? undefined
      : request.path.relative({ from: request.repoRoot, to: target });
  return location?.relation === "within-root"
    ? location.path
    : target.replaceAll(NATIVE_SEPARATOR, SHOWN_SEPARATOR);
};

export const shownPathOfRepository: ShownPathOfRepository = (request) => {
  const link = packageLinkOf(request);
  return ({ target }) =>
    shownPathOf({ path: request.path, repoRoot: request.repoRoot, link, target });
};

const mapRunnerFailureToShown = (
  request: ShownRequest & { readonly failure: RunnerFailure },
): RunnerFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "piece-invalid":
    case "setting-undeclared":
    case "setting-kind-undeclared":
    case "setting-kind-unknown":
      return { ...failure, pieceRoot: shownPathOf({ ...request, target: failure.pieceRoot }) };
    case "pieces-on-old-entry":
      return {
        ...failure,
        pieceRoots: failure.pieceRoots.map((pieceRoot) =>
          shownPathOf({ ...request, target: pieceRoot }),
        ),
      };
    case "pieces-on-old-names":
      return {
        ...failure,
        pieces: failure.pieces.map((piece) => ({
          ...piece,
          pieceRoot: shownPathOf({ ...request, target: piece.pieceRoot }),
        })),
      };
    case "toolchain-shadowed":
      return {
        ...failure,
        location: shownPathOf({ ...request, target: failure.location }),
        installRoot: shownPathOf({ ...request, target: failure.installRoot }),
      };
    case "file-unreadable":
    case "file-unparseable":
    case "tool-failed":
    case "plugin-conflict":
    case "team-config-unloadable":
    case "runner-invalid-output":
    case "case-alongside-unsupported":
    case "toolchain-unavailable":
      return failure;
  }
};

const mapEngineFailureToShown = (
  request: ShownRequest & {
    readonly failure: Extract<LoadFailure, { readonly kind: "runner-failed" | "engine-failed" }>;
  },
): LoadFailure => {
  const { failure } = request;
  const [first, ...rest] = failure.failures;
  return {
    ...failure,
    failures: [
      mapRunnerFailureToShown({ ...request, failure: first }),
      ...rest.map((each) => mapRunnerFailureToShown({ ...request, failure: each })),
    ],
  };
};

export const mapFailureToShownFailure = (
  request: ShownRequest & { readonly failure: LoadFailure },
): LoadFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "records-unsplittable":
    case "unsupported-version":
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
    case "rule-set-half-upgraded":
    case "item-facts-in-page":
      return { ...failure, path: shownPathOf({ ...request, target: failure.path }) };
    case "records-in-both-layouts":
      return {
        ...failure,
        path: shownPathOf({ ...request, target: failure.path }),
        folder: shownPathOf({ ...request, target: failure.folder }),
      };
    case "runner-failed":
    case "engine-failed":
      return mapEngineFailureToShown({ ...request, failure });
    case "arguments-invalid":
    case "install-root-unresolvable":
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
    case "rule-sets-share-a-check":
    case "duplicate-clause":
    case "unknown-rule-set":
    case "unknown-discipline":
    case "unknown-clause":
    case "judgement-clause-selected":
    case "judgement-clause-listed":
    case "mechanism-not-allowed":
    case "runner-missing":
    case "piece-missing":
    case "engine-missing":
    case "engine-invalid":
    case "check-missing":
    case "not-ready-yet":
    case "config-absent":
    case "settings-in-both-versions":
    case "upgrade-needed":
    case "git-failed":
    case "config-root-untracked":
    case "selection-absent":
    case "unexpected-error":
      return failure;
  }
};
