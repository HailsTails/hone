import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { SymptomUnheld } from "../../../domain/language-layer/rule-content.ts";
import { createRunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import {
  type EachEngineFailure,
  mapEngineFailureToEachFailure,
  mapEngineFailureToFields,
} from "./engine-failure-fields.ts";
import {
  type LoadFailureDetails,
  mapDetailsToLoadFailureLines,
  mapDetailsToLoadFailureText,
  mapFieldsToDetail,
} from "./load-failure-details.ts";
import { mapRunLoadFailureToDetails } from "./load-failure-lines.ts";

type FrontDoorFailure = LoadFailure | SymptomUnheld;

type FrontDoorKind = FrontDoorFailure["kind"];

type FrontDoorFailureOfKind<Kind extends FrontDoorKind> = Extract<
  FrontDoorFailure,
  { readonly kind: Kind }
>;

type FrontDoorDetails = {
  readonly [Kind in FrontDoorKind]: (request: {
    readonly failure: FrontDoorFailureOfKind<Kind>;
  }) => LoadFailureDetails;
};

const PRINTED_ENGINE_KINDS: { readonly [Kind in EngineFailure["kind"]]: string } = {
  "engine-missing": "runner-missing",
  "check-missing": "piece-missing",
  "engine-invalid": "runner-invalid",
  "engine-failed": "runner-failed",
};

const mapEachEngineFailureToDetail = (failure: EachEngineFailure): string => {
  const [, ...fields] = mapEngineFailureToFields({ failure });
  return mapFieldsToDetail({ fields: [PRINTED_ENGINE_KINDS[failure.kind], ...fields] });
};

const mapEngineFailureToDetails = (request: {
  readonly failure: EngineFailure;
}): LoadFailureDetails => {
  const [first, ...rest] = mapEngineFailureToEachFailure(request.failure);
  return [mapEachEngineFailureToDetail(first), ...rest.map(mapEachEngineFailureToDetail)];
};

const mapContextFailureToDetails = (request: {
  readonly failure: FrontDoorFailure;
}): LoadFailureDetails =>
  mapRunLoadFailureToDetails({
    failure: createRunLoadFailure({ source: request.failure }),
    upgradeCommand: undefined,
  });

const FRONT_DOOR_DETAILS: FrontDoorDetails = {
  "arguments-invalid": mapContextFailureToDetails,
  "install-root-unresolvable": mapContextFailureToDetails,
  "unexpected-error": mapContextFailureToDetails,
  "not-ready-yet": mapContextFailureToDetails,
  "git-failed": mapContextFailureToDetails,
  "config-root-untracked": mapContextFailureToDetails,
  "convention-folder-untracked": mapContextFailureToDetails,
  "file-unreadable": mapContextFailureToDetails,
  "file-malformed": mapContextFailureToDetails,
  "file-unwritable": mapContextFailureToDetails,
  "symptom-catalogue-absent": mapContextFailureToDetails,
  "unsupported-version": mapContextFailureToDetails,
  "item-facts-in-page": ({ failure }) => [
    mapFieldsToDetail({ fields: [failure.kind, failure.path] }),
  ],
  "rule-sets-share-a-check": ({ failure }) => [
    mapFieldsToDetail({ fields: [failure.kind, failure.check, ...failure.ruleSets] }),
  ],
  "unknown-rule-set": mapContextFailureToDetails,
  "rule-set-invalid": mapContextFailureToDetails,
  "rule-set-not-upgraded": ({ failure }) => [
    mapFieldsToDetail({ fields: [failure.kind, failure.path] }),
  ],
  "rule-set-half-upgraded": ({ failure }) => [
    mapFieldsToDetail({ fields: [failure.kind, failure.path, ...failure.files] }),
  ],
  "reserved-rule-set-name": mapContextFailureToDetails,
  "rule-set-name-collision": mapContextFailureToDetails,
  "upgrade-needed": mapContextFailureToDetails,
  "config-absent": mapContextFailureToDetails,
  "settings-in-both-versions": mapContextFailureToDetails,
  "engine-missing": mapEngineFailureToDetails,
  "check-missing": mapEngineFailureToDetails,
  "engine-invalid": mapEngineFailureToDetails,
  "engine-failed": mapEngineFailureToDetails,
  "symptom-unheld": mapContextFailureToDetails,
};

export const mapLoadFailureToDetails = <Kind extends FrontDoorKind>(request: {
  readonly failure: FrontDoorFailureOfKind<Kind> & { readonly kind: Kind };
}): LoadFailureDetails => {
  const mapFailureToDetails: FrontDoorDetails[Kind] = FRONT_DOOR_DETAILS[request.failure.kind];
  return mapFailureToDetails(request);
};

export const mapLoadFailureToDetail = (request: { readonly failure: FrontDoorFailure }): string =>
  mapLoadFailureToDetails(request).join("\n");

export const mapLoadFailureToLines = (request: {
  readonly failure: FrontDoorFailure;
}): LoadFailureDetails =>
  mapDetailsToLoadFailureLines({ details: mapLoadFailureToDetails(request) });

export const mapLoadFailureToText = (request: { readonly failure: LoadFailure }): string =>
  mapDetailsToLoadFailureText({ details: mapLoadFailureToDetails(request) });
