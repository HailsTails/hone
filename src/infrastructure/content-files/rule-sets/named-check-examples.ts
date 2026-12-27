import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type {
  NamedCheckExamples,
  NamedCheckExamplesRepository,
} from "../../../application/ports/rule-set/named-check-examples.ts";
import {
  mapCheckNamesToAddressText,
  mapTextToCheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import type { TextForm } from "../../../domain/report/field-refused.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { MalformedDetail } from "../../../domain/report/malformed-detail.ts";
import type { Result } from "../../../domain/result.ts";
import {
  type AuthoredExamples,
  EXAMPLE_LISTS,
} from "../../../domain/rule-set/authored-rule-set-types.ts";
import type { CheckExamplesFault } from "../../../domain/rule-set/check-examples-fault.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { ConventionKey } from "../../../domain/settings/conventions.ts";
import {
  mapNamedPieceToCheckPiece,
  readNamedPiece,
  type NamedPiece,
} from "../../engines/named-piece.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { readDocumentFields } from "../document-fields.ts";
import { mapTextToJson } from "../parsed-json.ts";
import {
  allowCaseSchema,
  flagCaseSchema,
  mapDocumentToLayersFaults,
} from "./rule-set-documents.ts";

const EXAMPLE_CONVENTIONS = ["layers", "generated"] as const satisfies readonly ConventionKey[];

type FilePorts = { readonly fileText: FileTextPort; readonly path: Pick<PathPort, "join"> };

type Lookup = Parameters<NamedCheckExamplesRepository["read"]>[0];

const checkTagSchema = z
  .stringFormat<TextForm>("check-address", (text) => mapTextToCheckNames({ text }) !== undefined)
  .optional();

const examplesSchema = z.strictObject({
  flag: z.array(flagCaseSchema.extend({ check: checkTagSchema })),
  allow: z.array(allowCaseSchema.extend({ check: checkTagSchema })),
});

export const isAuthoredExamplesSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.input<typeof examplesSchema>>,
  AuthoredExamples
> = true;

type ExamplesDocument = z.output<typeof examplesSchema>;

type Example = ExamplesDocument["flag"][number];

const createMalformedFailure = (request: {
  readonly path: string;
  readonly detail: MalformedDetail;
}): { readonly outcome: "failed"; readonly error: VersionTwoLoadFailure } => ({
  outcome: "failed",
  error: { kind: "file-malformed", ...request },
});

const readExamplesDocument = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<ExamplesDocument, VersionTwoLoadFailure> => {
  const { path } = request;
  const read = request.fileText.read({ path });
  if (read.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path, detail: read.error.detail },
    };
  }
  const document = mapTextToJson({ text: read.value });
  if (document.outcome === "failed") {
    return createMalformedFailure({ path, detail: document.error });
  }
  const parsed = readDocumentFields({ schema: examplesSchema, document: document.value });
  const faults = [
    ...(parsed.outcome === "failed" ? parsed.error : []),
    ...mapDocumentToLayersFaults({ document: document.value }),
  ];
  return parsed.outcome === "failed" || faults.length > 0
    ? createMalformedFailure({ path, detail: { kind: "check-examples", faults } })
    : parsed;
};

const listExampleChecks = (
  request: Lookup & { readonly piece: NamedPiece },
): Result<ReadonlySet<string>, VersionTwoLoadFailure> => {
  const owner = request.piece.exampleOwner;
  const ownerAddress = mapCheckNamesToAddressText(owner);
  const formHomes =
    mapCheckNamesToAddressText(request.piece.implementation) === ownerAddress
      ? Object.values(request.piece.forms).map(mapCheckNamesToAddressText)
      : [];
  const addresses = new Set<string>([ownerAddress, ...formHomes]);
  if (!addresses.has(request.check)) {
    return createMalformedFailure({
      path: request.piece.declarationPath,
      detail: {
        kind: "examples-shared-without-form",
        check: request.check,
        owner: ownerAddress,
      },
    });
  }
  return { outcome: "ok", value: addresses };
};

const mapTagsToFaults = (request: {
  readonly examples: readonly Example[];
  readonly checks: ReadonlySet<string>;
}): readonly CheckExamplesFault[] =>
  request.examples.flatMap(({ name: example, check }): readonly CheckExamplesFault[] => {
    if (check === undefined) {
      return request.checks.size > 1 ? [{ kind: "shared-example-without-check", example }] : [];
    }
    return request.checks.has(check) ? [] : [{ kind: "example-of-unknown-check", example, check }];
  });

const mapExampleToFaults = (request: {
  readonly example: Example;
  readonly piece: NamedPiece;
}): readonly CheckExamplesFault[] => {
  const { name: example, edition } = request.example;
  const { conventions, editions } = request.piece;
  const unread = EXAMPLE_CONVENTIONS.filter(
    (convention) => request.example[convention] !== undefined && !conventions.includes(convention),
  ).map((convention): CheckExamplesFault => ({
    kind: "example-convention-unread",
    example,
    convention,
  }));
  return edition === undefined || editions.declared.includes(edition)
    ? unread
    : [
        {
          kind: "example-edition-undeclared",
          example,
          edition,
          declared: editions.declared,
        },
        ...unread,
      ];
};

const mapDocumentToCheckExamples = (request: {
  readonly check: string;
  readonly engine: EngineId;
  readonly piece: NamedPiece;
  readonly document: ExamplesDocument;
  readonly checks: ReadonlySet<string>;
}): Result<NamedCheckExamples, VersionTwoLoadFailure> => {
  const { check, piece, document, checks } = request;
  const path = piece.examplesPath;
  const tagFaults = mapTagsToFaults({ examples: [...document.flag, ...document.allow], checks });
  if (tagFaults.length > 0) {
    return createMalformedFailure({ path, detail: { kind: "check-examples", faults: tagFaults } });
  }
  const isOfCheck = (example: Example) => example.check === undefined || example.check === check;
  const examples = EXAMPLE_LISTS.flatMap((list) => document[list].filter(isOfCheck));
  const faults = [
    ...EXAMPLE_LISTS.filter((list) => !document[list].some(isOfCheck)).map(
      (list): CheckExamplesFault => ({ kind: "check-without-example", check, list }),
    ),
    ...examples.flatMap((example) => mapExampleToFaults({ example, piece })),
  ];
  return faults.length > 0
    ? createMalformedFailure({ path, detail: { kind: "check-examples", faults } })
    : {
        outcome: "ok",
        value: {
          piece: mapNamedPieceToCheckPiece({ mechanism: request.engine, piece }),
          examples: examples.map(({ check: _check, ...example }) => example),
        },
      };
};

const readExamples = (
  request: FilePorts & Lookup,
): Result<NamedCheckExamples, VersionTwoLoadFailure> => {
  const names = mapTextToCheckNames({ text: request.check });
  if (names === undefined) {
    return { outcome: "failed", error: { kind: "unknown-clause", address: request.check } };
  }
  const piece = readNamedPiece({ ...request, ...names, mechanism: request.engine });
  if (piece.outcome === "failed") {
    return piece;
  }
  const checks = listExampleChecks({ ...request, piece: piece.value });
  if (checks.outcome === "failed") {
    return checks;
  }
  const document = readExamplesDocument({
    fileText: request.fileText,
    path: piece.value.examplesPath,
  });
  return document.outcome === "failed"
    ? document
    : mapDocumentToCheckExamples({
        check: request.check,
        engine: request.engine,
        piece: piece.value,
        document: document.value,
        checks: checks.value,
      });
};

export const createNamedCheckExamplesRepository = (
  ports: FilePorts,
): NamedCheckExamplesRepository => ({
  read: (request) => readExamples({ ...ports, ...request }),
});
