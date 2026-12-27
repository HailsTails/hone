import type { Specific } from "../../language-layer/specifics.ts";
import type {
  CheckAddress,
  PointAddress,
  SymptomAddress,
} from "../../language-layer/symptom-catalogue.ts";
import type { FieldRefused } from "../../report/field-refused.ts";
import type { RecordsBaseAvailability } from "../../repository/records-base-availability.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { RuleSetName } from "../../rule-set/identifier-types.ts";
import type { OwnedName } from "../../rule-set/rule-set-identity.ts";
import type { ReadonlyJsonValue } from "../../settings/json-values/json-value.ts";
import type { WhyChainFault } from "../why-chain-fault.ts";
import type { WhyChain } from "../why-chain.ts";
import type { NamedFolderKind } from "./named-folder-kind.ts";
import type { RecordedReach } from "./recorded-reach.ts";
import type { Unjudged } from "./unjudged.ts";

export type RecordFault = FieldRefused | WhyChainFault;

export type OutsideParty =
  | { readonly kind: "package"; readonly dependency: string }
  | { readonly kind: "scheme-module"; readonly specifier: string }
  | { readonly kind: "scheme"; readonly scheme: string };

export type CarriedStanding = { readonly judgement: "established" } | Unjudged;

export type Carried<Lack extends string> = {
  readonly held: "carried";
  readonly entry: ReadonlyJsonValue;
  readonly lacks: readonly Lack[];
  readonly standing: CarriedStanding;
};

export type Stated = { readonly held: "stated" };

export type HeldAs = Stated["held"] | Carried<string>["held"];

export type SymptomReach =
  | { readonly reaches: "whole-symptom" }
  | { readonly reaches: "one-check"; readonly check: CheckAddress };

export type AuthorisedReach =
  | Extract<SymptomReach, { readonly reaches: "one-check" }>
  | { readonly reaches: "unknown-check"; readonly check: string };

export type RecordReach = SymptomReach | AuthorisedReach;

export type Debt = {
  readonly kind: "debt";
  readonly symptom: SymptomAddress;
  readonly reach: SymptomReach;
  readonly file: RepoPath;
  readonly note?: string;
  readonly findings?: number;
  readonly holding: Stated | Carried<never>;
};

export type WrittenCount = Required<Pick<Debt, "findings">>;

export type StatedDebt = Debt & { readonly holding: Stated };

type AuthorisedLocationLacks = readonly ["case", "owes", "whyChain"];

export type AuthorisedLocationLack = AuthorisedLocationLacks[number];

export const AUTHORISED_LOCATION_LACKS: AuthorisedLocationLacks = ["case", "owes", "whyChain"];

export type OwingNote =
  | { readonly kind: "unknown-case"; readonly case: string; readonly owes: string }
  | { readonly kind: "owes-not-owed"; readonly case: OwnedName; readonly owes: string };

export type CatalogueNote =
  | { readonly kind: "unknown-check"; readonly symptom: SymptomAddress; readonly check: string }
  | OwingNote;

export type Owing =
  | { readonly matches: "the-catalogue"; readonly case: OwnedName; readonly owes: PointAddress }
  | { readonly matches: "not-the-catalogue"; readonly note: OwingNote };

export type StatedOutsideParty = Exclude<OutsideParty, { readonly kind: "scheme" }>;

export type FlaggedNames = readonly [string, ...string[]];

export type BoundValues<Party extends OutsideParty> = {
  readonly "outside-party": Party;
  readonly "target-type": string;
  readonly "flagged-name": FlaggedNames;
  readonly pattern: string;
  readonly "referenced-from": string;
};

export type AuthorisedBinding<Party extends OutsideParty = OutsideParty> = Partial<
  Pick<BoundValues<Party>, Specific>
>;

export type StatedHolding = Stated & {
  readonly binding: AuthorisedBinding<StatedOutsideParty>;
  readonly owing: Owing;
  readonly whyChain: WhyChain;
};

export type AuthorisedHolding =
  | StatedHolding
  | (Carried<AuthorisedLocationLack> & { readonly binding: AuthorisedBinding });

export type AuthorisedLocation = {
  readonly kind: "authorised-location";
  readonly symptom: SymptomAddress;
  readonly reach: AuthorisedReach;
  readonly file: RepoPath;
  readonly holding: AuthorisedHolding;
};

export type Deviation = {
  readonly kind: "deviation";
  readonly recipe: OwnedName;
  readonly file: RepoPath;
  readonly reasonFails: string;
  readonly evidence: string;
  readonly ruleHolds: string;
};

export type DependencyRecord = {
  readonly kind: "dependency-record";
  readonly dependency: string;
  readonly nativeWay: string;
  readonly whyNotEnough: string;
  readonly peerRisk?: string;
};

export type HoneRecord = Debt | AuthorisedLocation | Deviation | DependencyRecord;

export type RecordsFolderKind = NamedFolderKind | "dependency-records";

export type RecordPlace = { readonly file: RepoPath; readonly index: number };

export type PlacedRecord = { readonly place: RecordPlace; readonly record: HoneRecord };

export type RecordRefusal =
  | { readonly kind: "form-refused"; readonly faults: readonly RecordFault[] }
  | { readonly kind: "unknown-symptom"; readonly symptom: string }
  | { readonly kind: "unknown-check"; readonly symptom: string; readonly check: string }
  | { readonly kind: "unknown-recipe"; readonly recipe: string }
  | {
      readonly kind: "recipe-reason-not-the-catalogues";
      readonly recipe: OwnedName;
      readonly recipeReason: string;
      readonly catalogueReason: string;
    }
  | { readonly kind: "named-ban"; readonly dependency: string }
  | { readonly kind: "no-check-named"; readonly symptom: string }
  | { readonly kind: "no-authorised-correct-use"; readonly symptom: string }
  | { readonly kind: "specific-not-bound"; readonly symptom: string; readonly specific: Specific }
  | { readonly kind: "specific-not-reported"; readonly check: string; readonly specific: Specific }
  | { readonly kind: "scheme-party-stated"; readonly outsideParty: string }
  | { readonly kind: "misplaced"; readonly belongsIn: RepoPath }
  | { readonly kind: "not-a-records-name"; readonly folder: RepoPath; readonly name: string }
  | { readonly kind: "carried-changed-since-base" }
  | { readonly kind: "held-at-moved-path"; readonly movedTo: RepoPath }
  | { readonly kind: "duplicate"; readonly of: RecordPlace };

export type StatedIdentity = {
  readonly answers?: RecordedReach | undefined;
  readonly file?: RepoPath | undefined;
  readonly outsideParty?: string | undefined;
  readonly targetType?: string | undefined;
  readonly flaggedNames?: readonly string[] | undefined;
  readonly pattern?: string | undefined;
};

export type RefusedRecord = {
  readonly place: RecordPlace;
  readonly refusals: readonly RecordRefusal[];
  readonly written?: HoneRecord;
  readonly stated?: StatedIdentity;
};

export type WrittenRecordsDocument = { readonly file: RepoPath; readonly document: unknown };

export type RecordsAtRevision = {
  readonly documents: readonly WrittenRecordsDocument[];
  readonly unmapped: readonly ReadonlyJsonValue[];
};

export type RecordsAtBase =
  | ({ readonly measured: "yes" } & RecordsAtRevision)
  | { readonly measured: "no"; readonly base: RecordsBaseAvailability };

export type CarriedListing = {
  readonly place: RecordPlace;
  readonly lacks: readonly AuthorisedLocationLack[];
  readonly standing: CarriedStanding;
};

export type BaseMeasurement =
  | { readonly measured: "yes"; readonly placements: readonly PlacedRecord[] }
  | { readonly measured: "partial"; readonly placements: readonly PlacedRecord[] }
  | { readonly measured: "no"; readonly base: RecordsBaseAvailability };

export type RecordNote = { readonly place: RecordPlace; readonly note: CatalogueNote };

export type CountNote = {
  readonly place: RecordPlace;
  readonly note: { readonly kind: "count-missing"; readonly debt: Debt };
};

export type RecordsReading = {
  readonly records: readonly PlacedRecord[];
  readonly refused: readonly RefusedRecord[];
  readonly notes: readonly RecordNote[];
  readonly base: BaseMeasurement;
};

export type RecordsDocumentRefusal =
  | { readonly kind: "not-a-records-file"; readonly file: RepoPath }
  | {
      readonly kind: "unknown-rule-set";
      readonly file: RepoPath;
      readonly ruleSet: RuleSetName;
      readonly settingsFile: RepoPath;
    }
  | {
      readonly kind: "document-refused";
      readonly file: RepoPath;
      readonly fields: readonly FieldRefused[];
    }
  | { readonly kind: "place-unread"; readonly file: RepoPath; readonly index: number };
