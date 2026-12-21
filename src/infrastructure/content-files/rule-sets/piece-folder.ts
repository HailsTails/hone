import type { CatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { INSTALL_ENGINES_SEGMENTS } from "../../node/modules/install-layout.ts";

export type RuleSetPlace = {
  readonly ruleSetRoot: string;
  readonly installRoot: string;
};

export const createEnginesFolderSegments = (request: RuleSetPlace): readonly string[] =>
  request.ruleSetRoot === request.installRoot ? INSTALL_ENGINES_SEGMENTS : ["engines"];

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
