import type { EngineCheck } from "../../../../application/ports/engine/engine-run.ts";
import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../../../domain/language-layer/check-address-text.ts";
import { qualifiedAddressOf } from "../../../../domain/language-layer/check-address.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createSlashedPath } from "../../protocol/toolchain/slashed-path.ts";

export const REVIEW_PROJECTION = repoPathSchema.parse("hone.review.json");

const REVIEW_PROJECTION_VERSION = 1;

const LENS_SEGMENTS = ["methods", "lenses"];

type ReviewPlace = {
  readonly path: Pick<PathPort, "join" | "relative">;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
};

const mapFileToShown = (request: ReviewPlace & { readonly file: string }): string => {
  const location = request.path.relative({ from: request.repoRoot, to: request.file });
  return createSlashedPath([location.relation === "within-root" ? location.path : request.file]);
};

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
    readonly bindings: readonly Pick<CheckBinding, "address" | "engine">[];
  },
): string => {
  const reviewed = new Set<CheckAddressText>(
    request.bindings.filter(({ engine }) => engine === "review").map(({ address }) => address),
  );
  const checks = request.checks
    .filter((check) => reviewed.has(mapEngineCheckToAddressText(check)))
    .map((check) => mapCheckToEntry({ ...request, check }));
  return `${JSON.stringify({ version: REVIEW_PROJECTION_VERSION, checks }, null, 2)}\n`;
};
