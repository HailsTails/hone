import type { FieldPath } from "../../domain/json-values/field-refused.ts";
import type {
  FlaggedNames,
  RecordPlace,
  RecordRefusal,
  RefusedRecord,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RecordsEdit } from "../../domain/records/hone-records/records-edit.ts";
import type { Why } from "../../domain/records/why-chain.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { OwnedName } from "../../domain/rule-set/rule-set-identity.ts";

export type AuthoriseRequest = {
  readonly answers: OwnedName;
  readonly file: RepoPath;
  readonly outsideParty?: string;
  readonly targetType?: string;
  readonly flaggedNames?: FlaggedNames;
  readonly pattern?: string;
  readonly case: string;
  readonly owes: string;
  readonly whys: readonly Why[];
  readonly rootCause: string;
  readonly rootEvidence: string;
  readonly readback: string;
  readonly owner: string;
};

export type AuthoriseIntent = "add" | "repoint";

export type Authorising =
  | { readonly judged: "accepted"; readonly edit: RecordsEdit }
  | { readonly judged: "already-held"; readonly heldIn: RepoPath }
  | { readonly judged: "refused"; readonly refusals: readonly RecordRefusal[] };

export type EvidenceRepointing =
  | { readonly judged: "repointed"; readonly edit: RecordsEdit; readonly place: RecordPlace }
  | { readonly judged: "already-held"; readonly heldIn: RepoPath }
  | { readonly judged: "not-held" }
  | { readonly judged: "held-refused"; readonly refused: readonly RefusedRecord[] }
  | { readonly judged: "held-carried"; readonly place: RecordPlace }
  | { readonly judged: "not-repointable"; readonly differing: readonly FieldPath[] }
  | { readonly judged: "refused"; readonly refusals: readonly RecordRefusal[] };

export type AuthoriseOutcome =
  | { readonly intent: "add"; readonly authorising: Authorising }
  | { readonly intent: "repoint"; readonly repointing: EvidenceRepointing };
