import { isCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { engineIdSchema } from "../../hone-config-file/identifiers.ts";
import { RUNNER_FOLDER } from "../../node/modules/install-layout.ts";
import {
  createEnginesFolderSegments,
  createNamedPieceFolderSegments,
  type RuleSetPlace,
} from "../rule-sets/piece-folder.ts";

export type PieceLocation = {
  readonly file: string;
  readonly ruleSetRoot: string;
  readonly engine: EngineId;
  readonly ownFolders: readonly (readonly string[])[];
};

export type PieceLocationFailure =
  | { readonly kind: "unknown-engine"; readonly file: string; readonly engine: string }
  | { readonly kind: "not-a-piece-folder"; readonly file: string; readonly folder: string };

export type PieceLocations = Result<readonly PieceLocation[], PieceLocationFailure>;

export type FileInRuleSet = RuleSetPlace & { readonly file: string };

export type MapFileToPieceLocations = (request: FileInRuleSet) => PieceLocations;

export const NO_PIECES: PieceLocations = { outcome: "ok", value: [] };

const mapPathToNormalised = (path: string): string =>
  path === "." ? "" : path.replace(/^(?:\.\/)+/, "");

export const mapPlaceToNormalised = (place: RuleSetPlace): RuleSetPlace => ({
  ruleSetRoot: mapPathToNormalised(place.ruleSetRoot),
  installRoot: mapPathToNormalised(place.installRoot),
});

export const mapFileToSegmentsUnder = (request: {
  readonly file: string;
  readonly ruleSetRoot: string;
  readonly folder: readonly string[];
}): readonly string[] | undefined => {
  const file = mapPathToNormalised(request.file);
  const root = mapPathToNormalised(request.ruleSetRoot);
  const prefix = `${[...(root === "" ? [] : [root]), ...request.folder].join("/")}/`;
  return file.startsWith(prefix) && !file.endsWith(".test.ts") && file.endsWith(".ts")
    ? file.slice(prefix.length).split("/")
    : undefined;
};

const mapSegmentsToLocation = (
  request: FileInRuleSet & { readonly engine: EngineId; readonly segments: readonly string[] },
): PieceLocation | undefined => {
  const { file, ruleSetRoot, engine } = request;
  const [, symptom, check, ...sources] = request.segments;
  return symptom !== undefined &&
    isCatalogueName(symptom) &&
    check !== undefined &&
    isCatalogueName(check) &&
    sources.length > 0
    ? {
        file,
        ruleSetRoot,
        engine,
        ownFolders: [createNamedPieceFolderSegments({ ...request, symptom, check })],
      }
    : undefined;
};

type RuleSetOwner = "install" | "team";

const mapPlaceToOwner = (place: RuleSetPlace): RuleSetOwner => {
  const { ruleSetRoot, installRoot } = mapPlaceToNormalised(place);
  return ruleSetRoot === installRoot ? "install" : "team";
};

const mapUnknownEngineToLocations = (
  request: FileInRuleSet & { readonly engine: string; readonly segments: readonly string[] },
): PieceLocations => {
  const { engine, segments } = request;
  const [, folder] = segments;
  const isInstallSupport =
    mapPlaceToOwner(request) === "install" &&
    (segments.length < 3 ||
      folder === RUNNER_FOLDER ||
      engine === "protocol" ||
      engine === "package-scripts");
  return isInstallSupport
    ? NO_PIECES
    : { outcome: "failed", error: { kind: "unknown-engine", file: request.file, engine } };
};

export const mapFileToNamedPieceLocations: MapFileToPieceLocations = (request) => {
  const segments = mapFileToSegmentsUnder({
    ...request,
    folder: createEnginesFolderSegments(mapPlaceToNormalised(request)),
  });
  if (segments === undefined) return NO_PIECES;
  const [engineText = "", folder] = segments;
  const engine = engineIdSchema.safeParse(engineText);
  if (!engine.success)
    return mapUnknownEngineToLocations({ ...request, engine: engineText, segments });
  const isEnginesOwnFile = segments.length === 2 && mapPlaceToOwner(request) === "install";
  if (folder === RUNNER_FOLDER || isEnginesOwnFile) return NO_PIECES;
  const location = mapSegmentsToLocation({ ...request, segments, engine: engine.data });
  return location === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "not-a-piece-folder",
          file: request.file,
          folder: segments.slice(0, -1).join("/"),
        },
      }
    : { outcome: "ok", value: [location] };
};
