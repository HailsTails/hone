import { isDisciplineId } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import {
  mapFileToSegmentsUnder,
  type MapFileToPieceLocations,
  NO_PIECES,
} from "../../content-files/import-boundaries/piece-location.ts";
import { RUNNER_FOLDER } from "../../node/modules/install-layout.ts";
import { versionOneEngineIdSchema } from "./version-one-engine-id.ts";
import {
  createPieceFolderSegments,
  createVersionOneEnginesFolderSegments,
} from "./version-one-piece-folder.ts";

export const mapFileToVersionOnePieceLocations: MapFileToPieceLocations = (request) => {
  const { file, ruleSetRoot } = request;
  const segments = mapFileToSegmentsUnder({
    file,
    ruleSetRoot,
    folder: createVersionOneEnginesFolderSegments(request),
  });
  if (segments === undefined || segments.length < 3) return NO_PIECES;
  const [engineText = "", discipline = ""] = segments;
  if (discipline === RUNNER_FOLDER) return NO_PIECES;
  const engine = versionOneEngineIdSchema.safeParse(engineText);
  if (!engine.success) {
    return { outcome: "failed", error: { kind: "unknown-engine", file, engine: engineText } };
  }
  if (!isDisciplineId(discipline)) {
    return {
      outcome: "failed",
      error: { kind: "not-a-piece-folder", file, folder: `${engineText}/${discipline}` },
    };
  }
  return {
    outcome: "ok",
    value: [
      {
        file,
        ruleSetRoot,
        engine: engine.data,
        ownFolders: [
          createPieceFolderSegments({ ...request, mechanism: engine.data, discipline }),
          [ruleSetRoot, "rules", discipline],
        ],
      },
    ],
  };
};
