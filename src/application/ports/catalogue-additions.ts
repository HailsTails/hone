import type { RecordKindName } from "../../domain/language-layer/authored-item-types.ts";
import type { CatalogueReadFailure } from "../../domain/language-layer/catalogue-failure.ts";
import type { CatalogueFault } from "../../domain/language-layer/catalogue-fault.ts";
import type { CheckAddressText } from "../../domain/language-layer/check-address-text.ts";
import type {
  Recipe,
  Symptom,
  TodaysRecordFormat,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { RuleSetIdentity } from "../../domain/rule-set/rule-set-identity-types.ts";
import type { FileTextPort } from "./file-system/file-text-port.ts";
import type { PathPort } from "./host/path-port.ts";

export type FormatsOfToday = Readonly<Partial<Record<RecordKindName, TodaysRecordFormat>>>;

export type HeldNames = {
  readonly symptoms: readonly Pick<Symptom, "name">[];
  readonly recipes: readonly Pick<Recipe, "name">[];
};

export type CatalogueAdditions = {
  readonly formatsOfToday: FormatsOfToday;
  readonly namedChecks: readonly string[];
  readonly reviewOnlyChecks: readonly CheckAddressText[];
  readonly findFormRepeats: () => readonly CatalogueFault[];
  readonly findFaults: (request: HeldNames) => readonly CatalogueFault[];
};

export type ReadCatalogueAdditions = (request: {
  readonly fileText: FileTextPort;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly ruleSet: RuleSetIdentity;
}) => Result<CatalogueAdditions, CatalogueReadFailure>;
