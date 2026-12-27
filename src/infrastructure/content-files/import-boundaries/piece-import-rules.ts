import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { ImportBinding, WrittenImport } from "../../../domain/runner/written-import-types.ts";
import {
  createRunnerFolderSegments,
  INSTALL_INFRASTRUCTURE_SEGMENTS,
  INSTALL_SOURCE_FOLDER,
} from "../../node/modules/install-layout.ts";
import { mapTextToJson } from "../parsed-json.ts";
import {
  type MapFileToPieceLocations,
  NO_PIECES,
  type PieceLocation,
  type PieceLocationFailure,
  type PieceLocations,
} from "./piece-location.ts";
import { pieceTypePackagesSchema } from "./piece-type-packages-schema.ts";

export type PieceImportRefusal =
  | {
      readonly specifier: string;
      readonly reason:
        | "outside-piece-reach"
        | "value-import-of-package"
        | "package-not-listed"
        | "dynamic-import";
    }
  | { readonly line: number; readonly reason: "computed-import" };

export type FileImportRefusal = PieceImportRefusal & { readonly file: string };

export type FileImports = {
  readonly file: string;
  readonly imports: readonly WrittenImport[];
};

export type PieceImportFindings = {
  readonly pieces: readonly PieceLocation[];
  readonly refusals: readonly FileImportRefusal[];
};

export type PieceImportFindingsFailure =
  | PieceLocationFailure
  | { readonly kind: "type-packages-missing"; readonly path: string }
  | { readonly kind: "type-packages-malformed"; readonly path: string; readonly detail: string };

export type LocatedRuleSet = {
  readonly root: string;
  readonly mapFileToLocations: MapFileToPieceLocations;
};

const findPieceLocations = (request: {
  readonly file: string;
  readonly ruleSets: readonly LocatedRuleSet[];
  readonly installRoot: string;
}): PieceLocations => {
  const { file, installRoot } = request;
  const attempts = request.ruleSets.map(({ root, mapFileToLocations }) =>
    mapFileToLocations({ file, ruleSetRoot: root, installRoot }),
  );
  return (
    attempts.find((attempt) => attempt.outcome === "failed" || attempt.value.length > 0) ??
    NO_PIECES
  );
};

const readPieceLocations = (request: {
  readonly files: readonly string[];
  readonly ruleSets: readonly LocatedRuleSet[];
  readonly installRoot: string;
}): PieceLocations => {
  const located = request.files.map((file) => findPieceLocations({ ...request, file }));
  const failed = located.find((location) => location.outcome === "failed");
  return (
    failed ?? {
      outcome: "ok",
      value: located.flatMap((location) => (location.outcome === "ok" ? location.value : [])),
    }
  );
};

const specifierKindOf = (request: { readonly specifier: string }): "relative" | "package" =>
  request.specifier.startsWith("./") || request.specifier.startsWith("../")
    ? "relative"
    : "package";

const findRelativeRefusals = (request: {
  readonly path: PathPort;
  readonly installRoot: string;
  readonly piece: PieceLocation;
  readonly specifier: string;
}): readonly PieceImportRefusal[] => {
  const target = request.path.joinRepository({
    segments: [request.path.repositoryDirectoryOf({ path: request.piece.file }), request.specifier],
  });
  const reach = [
    ...request.piece.ownFolders,
    createRunnerFolderSegments({
      installRoot: request.installRoot,
      engine: request.piece.engine,
    }),
    [request.installRoot, INSTALL_SOURCE_FOLDER, "domain"],
    [request.installRoot, INSTALL_SOURCE_FOLDER, "application", "ports"],
    [request.installRoot, ...INSTALL_INFRASTRUCTURE_SEGMENTS, "content-files"],
    [request.installRoot, ...INSTALL_INFRASTRUCTURE_SEGMENTS, "kernel"],
  ].map((segments) => `${request.path.joinRepository({ segments })}/`);
  return reach.some((folder) => target.startsWith(folder))
    ? []
    : [{ specifier: request.specifier, reason: "outside-piece-reach" }];
};

type PieceReach = {
  readonly path: PathPort;
  readonly installRoot: string;
  readonly piece: PieceLocation;
  readonly typePackages: readonly string[];
};

const mapPackageImportToRefusals = (request: {
  readonly specifier: string;
  readonly binding: ImportBinding;
  readonly typePackages: readonly string[];
}): readonly PieceImportRefusal[] => {
  const { specifier } = request;
  if (request.binding !== "type-only") return [{ specifier, reason: "value-import-of-package" }];
  return request.typePackages.includes(specifier)
    ? []
    : [{ specifier, reason: "package-not-listed" }];
};

const mapStaticImportToRefusals = (
  request: PieceReach & { readonly specifier: string; readonly binding: ImportBinding },
): readonly PieceImportRefusal[] =>
  specifierKindOf({ specifier: request.specifier }) === "relative"
    ? findRelativeRefusals(request)
    : mapPackageImportToRefusals(request);

const mapWrittenImportToRefusals = (
  request: PieceReach & { readonly written: WrittenImport },
): readonly PieceImportRefusal[] => {
  const { written } = request;
  if (written.form === "module-mock") return [];
  if (written.specifier.site === "computed") {
    return [{ line: written.specifier.line, reason: "computed-import" }];
  }
  const specifier = written.specifier.text;
  switch (written.form) {
    case "import-from":
    case "export-from":
      return mapStaticImportToRefusals({ ...request, specifier, binding: written.binding });
    case "side-effect-import":
      return mapStaticImportToRefusals({ ...request, specifier, binding: "value" });
    case "import-equals":
    case "import-type":
    case "import-call":
    case "require-call":
      return [{ specifier, reason: "dynamic-import" }];
  }
};

export const mapImportsToPieceRefusals = (
  request: PieceReach & { readonly imports: readonly WrittenImport[] },
): readonly PieceImportRefusal[] =>
  request.imports.flatMap((written) => mapWrittenImportToRefusals({ ...request, written }));

type TypePackagesByEngine = Readonly<Record<string, readonly string[]>>;

const readTypePackages = (request: {
  readonly path: PathPort;
  readonly installRoot: string;
  readonly engine: EngineId;
  readonly typePackageTexts: Readonly<Record<string, string>>;
}): Result<readonly string[], PieceImportFindingsFailure> => {
  const listPath = request.path.joinRepository({
    segments: [...createRunnerFolderSegments(request), "piece-type-packages.json"],
  });
  const text = Object.entries(request.typePackageTexts).find(
    ([key]) => request.path.joinRepository({ segments: [key] }) === listPath,
  );
  if (text === undefined) {
    return { outcome: "failed", error: { kind: "type-packages-missing", path: listPath } };
  }
  const json = mapTextToJson({ text: text[1] });
  if (json.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "type-packages-malformed", path: listPath, detail: json.error.text },
    };
  }
  const parsed = pieceTypePackagesSchema.safeParse(json.value);
  if (!parsed.success) {
    return {
      outcome: "failed",
      error: { kind: "type-packages-malformed", path: listPath, detail: parsed.error.message },
    };
  }
  return { outcome: "ok", value: parsed.data };
};

const readTypePackagesByEngine = (request: {
  readonly path: PathPort;
  readonly installRoot: string;
  readonly pieces: readonly PieceLocation[];
  readonly typePackageTexts: Readonly<Record<string, string>>;
}): Result<TypePackagesByEngine, PieceImportFindingsFailure> =>
  [...new Set(request.pieces.map((piece) => piece.engine))].reduce<
    Result<TypePackagesByEngine, PieceImportFindingsFailure>
  >((collected, engine) => readTypePackagesForEngine({ ...request, collected, engine }), {
    outcome: "ok",
    value: {},
  });

const readTypePackagesForEngine = (request: {
  readonly path: PathPort;
  readonly installRoot: string;
  readonly typePackageTexts: Readonly<Record<string, string>>;
  readonly collected: Result<TypePackagesByEngine, PieceImportFindingsFailure>;
  readonly engine: EngineId;
}): Result<TypePackagesByEngine, PieceImportFindingsFailure> => {
  if (request.collected.outcome === "failed") {
    return request.collected;
  }
  const listed = readTypePackages(request);
  if (listed.outcome === "failed") {
    return listed;
  }
  return {
    outcome: "ok",
    value: { ...request.collected.value, [request.engine]: listed.value },
  };
};

const mapFileToImportRefusals = (
  request: FileImports & {
    readonly path: PathPort;
    readonly installRoot: string;
    readonly pieces: readonly PieceLocation[];
    readonly packages: TypePackagesByEngine;
  },
): readonly FileImportRefusal[] =>
  request.pieces
    .filter((piece) => piece.file === request.file)
    .flatMap((piece) =>
      mapImportsToPieceRefusals({
        ...request,
        piece,
        typePackages: request.packages[piece.engine] ?? [],
      }).map((refusal) => ({
        file: request.file,
        ...refusal,
      })),
    );

export const mapImportsToPieceFindings = (request: {
  readonly path: PathPort;
  readonly installRoot: string;
  readonly ruleSets: readonly LocatedRuleSet[];
  readonly files: readonly FileImports[];
  readonly typePackageTexts: Readonly<Record<string, string>>;
}): Result<PieceImportFindings, PieceImportFindingsFailure> => {
  const located = readPieceLocations({
    files: request.files.map(({ file }) => file),
    ruleSets: request.ruleSets,
    installRoot: request.installRoot,
  });
  if (located.outcome === "failed") {
    return located;
  }
  const pieces = located.value;
  const packages = readTypePackagesByEngine({ ...request, pieces });
  if (packages.outcome === "failed") {
    return packages;
  }
  return {
    outcome: "ok",
    value: {
      pieces,
      refusals: request.files.flatMap((source) =>
        mapFileToImportRefusals({ ...request, ...source, pieces, packages: packages.value }),
      ),
    },
  };
};
