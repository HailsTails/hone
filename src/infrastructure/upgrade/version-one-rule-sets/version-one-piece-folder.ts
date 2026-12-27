import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { DisciplineId } from "../../../domain/rule-set/upgrade/version-one-identifier-types.ts";
import type { RuleSetPlace } from "../../content-files/rule-sets/piece-folder.ts";
import { INSTALL_ENGINES_SEGMENTS } from "../../node/modules/install-layout.ts";
import { versionOneEngineNameOf } from "./version-one-engine-id.ts";

export const createVersionOneEnginesFolderSegments = (request: RuleSetPlace): readonly string[] =>
  request.ruleSetRoot === request.installRoot ? INSTALL_ENGINES_SEGMENTS : ["mechanisms"];

const createVersionOneEngineFolder = (
  request: RuleSetPlace & { readonly mechanism: EngineId },
): string =>
  request.ruleSetRoot === request.installRoot
    ? request.mechanism
    : versionOneEngineNameOf(request.mechanism);

export const createPieceFolderSegments = (
  request: RuleSetPlace & {
    readonly mechanism: EngineId;
    readonly discipline: DisciplineId;
  },
): readonly string[] => [
  request.ruleSetRoot,
  ...createVersionOneEnginesFolderSegments(request),
  createVersionOneEngineFolder(request),
  request.discipline,
];
