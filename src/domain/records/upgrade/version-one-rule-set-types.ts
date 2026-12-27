import type { AnchorKind } from "../../finding/anchor.ts";
import type {
  CheckExceptions,
  CheckSettingDeclarations,
} from "../../rule-set/authored-rule-set-types.ts";
import type { DeclaredEditions } from "../../rule-set/edition-types.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { SourceCase } from "../../rule-set/rule-set-types.ts";
import type {
  ClauseId,
  DisciplineId,
} from "../../rule-set/upgrade/version-one-identifier-types.ts";

export type ClauseDefinition =
  | {
      readonly kind: "mechanical";
      readonly id: ClauseId;
      readonly mechanisms: readonly EngineId[];
      readonly anchor: AnchorKind;
      readonly exceptions: CheckExceptions;
      readonly cases: {
        readonly flag: readonly SourceCase[];
        readonly allow: readonly SourceCase[];
      };
    }
  | {
      readonly kind: "judgement";
      readonly id: ClauseId;
      readonly enforcedBy: "review";
    };

export type DisciplineFile = {
  readonly version: 1;
  readonly id: DisciplineId;
  readonly clauses: readonly ClauseDefinition[];
};

export type PieceFile = {
  readonly version: 1;
  readonly discipline: DisciplineId;
  readonly mechanism: EngineId;
  readonly clauses: readonly {
    readonly clause: ClauseId;
    readonly settings: unknown;
    readonly clauseSettings: CheckSettingDeclarations;
    readonly editions: DeclaredEditions;
  }[];
};
