import type { CatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import { versionOneEngineNameOf } from "../../../domain/rule-set/engine-id.ts";
import type { DisciplineId, EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { INSTALL_ENGINES_SEGMENTS } from "../../node/modules/install-layout.ts";

type RuleSetPlace = {
  readonly ruleSetRoot: string;
  readonly installRoot: string;
};

export const createEnginesFolderSegments = (request: RuleSetPlace): readonly string[] =>
  request.ruleSetRoot === request.installRoot ? INSTALL_ENGINES_SEGMENTS : ["engines"];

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

export const createNamedPieceFolderSegments = (
  request: RuleSetPlace & {
    readonly mechanism: EngineId;
    readonly symptom: CatalogueName;
    readonly check: CatalogueName;
  },
): readonly string[] => [
  request.ruleSetRoot,
  ...createEnginesFolderSegments(request),
  request.mechanism,
  request.symptom,
  request.check,
];
