import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { readCheckSetting } from "./check-setting.ts";

const NUMBERED_REFERENCE = /\([^()\s]*\d[^()\s]*\)/;
const TRACKED_REFERENCE_PATTERN = new RegExp(NUMBERED_REFERENCE.source, "g");
const LEADING_TRACKED_REFERENCE_PATTERN = new RegExp(`^\\s*(${NUMBERED_REFERENCE.source})`);
const WHOLE_NUMBERED_REFERENCE_PATTERN = new RegExp(`^${NUMBERED_REFERENCE.source}$`);

export const numberedReferenceKind = (text: string): "numbered" | "other" =>
  WHOLE_NUMBERED_REFERENCE_PATTERN.test(text) ? "numbered" : "other";

export type TrackedCheck = {
  readonly binding: CheckBinding;
  readonly trackers: readonly RegExp[];
};

export type Tracking = "tracked" | "untracked";

const readTrackedCheck = (request: {
  readonly binding: CheckBinding;
}): Result<readonly TrackedCheck[], PieceFailure> => {
  const trackers = readCheckSetting({
    binding: request.binding,
    name: "trackerPatterns",
    kind: "pattern-list",
  });
  return trackers.outcome === "failed"
    ? trackers
    : { outcome: "ok", value: [{ binding: request.binding, trackers: trackers.value }] };
};

export const trackedChecksOf = (request: {
  readonly bindings: readonly CheckBinding[];
}): Result<readonly TrackedCheck[], PieceFailure> =>
  gatheredOutcomes({
    outcomes: request.bindings.map((binding) => readTrackedCheck({ binding })),
  });

export const trackingReference = (request: {
  readonly reference: string;
  readonly tracked: TrackedCheck;
}): Tracking =>
  request.tracked.trackers.some((tracker) => tracker.test(request.reference))
    ? "tracked"
    : "untracked";

export const trackingAnywhere = (request: {
  readonly text: string;
  readonly tracked: TrackedCheck;
}): Tracking =>
  Array.from(request.text.matchAll(TRACKED_REFERENCE_PATTERN), (match) => match[0]).some(
    (reference) => trackingReference({ ...request, reference }) === "tracked",
  )
    ? "tracked"
    : "untracked";

export const trackingAtStart = (request: {
  readonly text: string;
  readonly tracked: TrackedCheck;
}): Tracking => {
  const reference = LEADING_TRACKED_REFERENCE_PATTERN.exec(request.text)?.[1];
  return reference === undefined ? "untracked" : trackingReference({ ...request, reference });
};
