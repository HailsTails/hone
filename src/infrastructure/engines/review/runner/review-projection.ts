import type { EngineCheck } from "../../../../application/ports/engine/engine-run.ts";
import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../../../domain/language-layer/check-address-text.ts";
import { qualifiedAddressOf } from "../../../../domain/language-layer/check-address.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import { compareRuleSets } from "../../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { PackageLink } from "../../../command-line/installation/package-link.ts";
import { createShownPath } from "../../../command-line/installation/shown-path.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createSlashedPath } from "../../protocol/toolchain/slashed-path.ts";

export const REVIEW_PROJECTION = repoPathSchema.parse("hone.review.json");

const REVIEW_PROJECTION_VERSION = 1;

const LENS_SEGMENTS = ["methods", "lenses"];

type ReviewPlace = {
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly link: PackageLink;
};

const mapFileToShown = (request: ReviewPlace & { readonly file: string }): string =>
  createSlashedPath([createShownPath({ ...request, target: request.file })]);

const mapEngineCheckToAddressText = (check: EngineCheck): CheckAddressText =>
  mapCheckToAddressText({ check: { name: check.name, symptom: { name: check.symptom.name } } });

const mapCheckToEntry = (request: ReviewPlace & { readonly check: EngineCheck }) => {
  const { check } = request;
  const { symptomFile, pointFiles, lenses } = check.review;
  return {
    check: qualifiedAddressOf({
      ruleSet: check.symptom.ruleSet,
      address: mapEngineCheckToAddressText(check),
    }),
    title: check.symptom.title,
    ...(symptomFile === undefined
      ? {}
      : { symptom: mapFileToShown({ ...request, file: symptomFile }) }),
    rules: pointFiles.map((file) => mapFileToShown({ ...request, file })),
    lenses: lenses.map((lens) => ({
      name: lens,
      file: mapFileToShown({
        ...request,
        file: request.path.join({
          segments: [request.installRoot, ...LENS_SEGMENTS, `${lens}.md`],
        }),
      }),
    })),
  };
};

export const createReviewProjectionText = (
  request: ReviewPlace & {
    readonly checks: readonly EngineCheck[];
    readonly bindings: readonly Pick<CheckBinding, "address" | "engine" | "ruleSet">[];
  },
): string => {
  const reviewed = request.bindings.filter(({ engine }) => engine === "review");
  const checks = request.checks
    .filter((check) =>
      reviewed.some(
        ({ address, ruleSet }) =>
          address === mapEngineCheckToAddressText(check) &&
          compareRuleSets({ left: ruleSet, right: check.symptom.ruleSet }) === "same",
      ),
    )
    .map((check) => mapCheckToEntry({ ...request, check }));
  return `${JSON.stringify({ version: REVIEW_PROJECTION_VERSION, checks }, null, 2)}\n`;
};
