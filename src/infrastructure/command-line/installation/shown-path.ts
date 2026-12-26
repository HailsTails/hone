import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { ShownPathOfRepository } from "../../../application/ports/installation/shown-path-of.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import { type PackageLink, packageLinkOf } from "./package-link.ts";

export type ShownRequest = {
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath | undefined;
  readonly link: PackageLink;
};

const NATIVE_SEPARATOR = "\\";

const SHOWN_SEPARATOR = "/";

const PARENT_FOLDER = "..";

const REPOSITORY_FOLDER = ".";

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

export const createShownPath = (request: ShownRequest & { readonly target: string }): string => {
  const target = throughLink(request);
  const location =
    request.repoRoot === undefined
      ? undefined
      : request.path.relative({ from: request.repoRoot, to: target });
  if (location?.relation !== "within-root") {
    return target.replaceAll(NATIVE_SEPARATOR, SHOWN_SEPARATOR);
  }
  return location.path === "" ? REPOSITORY_FOLDER : location.path;
};

export const shownPathOfRepository: ShownPathOfRepository = (request) => {
  const link = packageLinkOf(request);
  return ({ target }) =>
    createShownPath({ path: request.path, repoRoot: request.repoRoot, link, target });
};

export const mapTargetToShown = (request: ShownRequest & { readonly target: string }): string =>
  isAbsolutePath(request.target) ? createShownPath(request) : request.target;

export const mapPathToShown = <Failure extends { readonly path: string }>(
  request: ShownRequest & { readonly failure: Failure },
): Failure => ({
  ...request.failure,
  path: mapTargetToShown({ ...request, target: request.failure.path }),
});
