export type PackageListing = "listed" | "unlisted";

export const mapSpecifierToPackageListing = (request: {
  readonly specifier: string;
  readonly packageNames: readonly string[];
}): PackageListing =>
  request.packageNames.some(
    (name) => request.specifier === name || request.specifier.startsWith(`${name}/`),
  )
    ? "listed"
    : "unlisted";
