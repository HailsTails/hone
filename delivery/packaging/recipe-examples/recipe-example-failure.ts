import type { DirectoryFailure } from "../../../src/application/ports/file-system/directory-port.ts";
import type { UnresolvablePath } from "../../../src/application/ports/host/path-port.ts";
import type { CheckAddressText } from "../../../src/domain/language-layer/check-address-text.ts";
import type { EngineId } from "../../../src/domain/rule-set/identifier-types.ts";
import type { CheckRunnerFailures } from "../../../src/domain/runner/conformance-types.ts";
import type { RunnerFailures } from "../../../src/domain/runner/runner-failure-types.ts";
import type { NamedPieceFailure } from "../../../src/infrastructure/engines/named-piece.ts";

export type RecipeExampleFailure =
  | { readonly kind: "not-a-check-address"; readonly check: CheckAddressText }
  | {
      readonly kind: "piece-unread";
      readonly check: CheckAddressText;
      readonly engine: EngineId;
      readonly failure: NamedPieceFailure;
    }
  | { readonly kind: "folder-unresolved"; readonly failure: UnresolvablePath }
  | { readonly kind: "folder-unlisted"; readonly failure: DirectoryFailure }
  | {
      readonly kind: "conformance-failed";
      readonly engine: EngineId;
      readonly failures: readonly CheckRunnerFailures[];
    }
  | { readonly kind: "walker-run-failed"; readonly failures: RunnerFailures };
