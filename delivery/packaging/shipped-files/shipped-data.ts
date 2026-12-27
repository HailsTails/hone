import {
  type FileRole,
  mapPathToFileRole,
} from "../../../src/infrastructure/content-files/item-folders/item-identity.ts";

const SHIPPED_DATA: readonly RegExp[] = [
  /^rules\/[^/]+\/discipline\.json$/,
  /^src\/infrastructure\/upgrade\/version-one-names\/version-one-names\.json$/,
  /^rules\/.+\.md$/,
  /^methods\/.+\.md$/,
  /^src\/infrastructure\/engines\/(?:walker|eslint)\/[^/]+\/[^/]+\/[^/]+\.examples\.json$/,
  /^src\/infrastructure\/content-files\/rule-sets\/check-examples\/[^/]+\/[^/]+\.examples\.json$/,
  /^src\/infrastructure\/engines\/.+\.md$/,
  /^src\/infrastructure\/engines\/oxlint\/runner\/toolchain\/disable-inspection\.json$/,
];

export type DataShipping = "shipped" | "not-shipped";

const RULES_FOLDER = "rules/";

const mapPathToItemRole = (request: { readonly path: string }): FileRole =>
  request.path.startsWith(RULES_FOLDER)
    ? mapPathToFileRole({ path: request.path.slice(RULES_FOLDER.length) })
    : "other";

export const mapPathToDataShipping = (request: { readonly path: string }): DataShipping =>
  SHIPPED_DATA.some((pattern) => pattern.test(request.path)) ||
  mapPathToItemRole(request) === "facts"
    ? "shipped"
    : "not-shipped";
