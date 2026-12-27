import type { AnchorKind } from "../../finding/anchor.ts";
import type {
  ClauseExceptions,
  ClauseSettingDeclarations,
} from "../../rule-set/authored-rule-set-types.ts";
import type { ClauseEditions } from "../../rule-set/edition-types.ts";
import type { ClauseId, DisciplineId, EngineId } from "../../rule-set/identifier-types.ts";
import type { SourceCase } from "../../rule-set/rule-set-types.ts";

export type ClauseDefinition =
  | {
      readonly kind: "mechanical";
      readonly id: ClauseId;
      readonly mechanisms: readonly EngineId[];
      readonly anchor: AnchorKind;
      readonly exceptions: ClauseExceptions;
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
    readonly clauseSettings: ClauseSettingDeclarations;
    readonly editions: ClauseEditions;
  }[];
};
