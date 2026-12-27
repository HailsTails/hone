import type { CatalogueReadFailure } from "../../domain/language-layer/catalogue-failure.ts";
import type {
  CatalogueHolding,
  ContentHolding,
  RecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { RuleSetIdentity } from "../../domain/rule-set/rule-set-identity-types.ts";
import type { FileTextPort } from "./file-system/file-text-port.ts";
import type { PathPort } from "./host/path-port.ts";

export type SymptomCatalogueRepository = {
  readonly read: () => Result<ContentHolding, CatalogueReadFailure>;
};

export type BoundCatalogueOf = (request: {
  readonly fileText: FileTextPort;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: AbsolutePath;
  readonly ruleSet: RuleSetIdentity;
  readonly installRoot: AbsolutePath;
  readonly inheritedRecordKinds: readonly RecordKind[];
}) => Result<CatalogueHolding, CatalogueReadFailure>;
