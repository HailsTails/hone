import type { Result } from "../../../src/domain/result.ts";
import type { PublicTypeEntry } from "../type-declarations/package-declarations.ts";
import type { PackageFile } from "./package-file.ts";

export type DeclarationFilesPort = {
  readonly emit: (request: {
    readonly packageRoot: string;
    readonly entries: readonly PublicTypeEntry[];
    readonly requiredPeers: readonly string[];
  }) => Promise<Result<readonly PackageFile[], string>>;
};
