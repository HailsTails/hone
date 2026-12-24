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
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { MalformedDetail } from "../../../domain/report/malformed-detail.ts";
import type { Result } from "../../../domain/result.ts";
import type { AuthoredExamples } from "../../../domain/rule-set/authored-rule-set-types.ts";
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
import { parsedJson } from "../parsed-json.ts";
import { clauseCasesSchema, sourceCaseSchema } from "./rule-set-documents.ts";

const EXAMPLE_CONVENTIONS = ["layers", "generated"] as const satisfies readonly ConventionKey[];

type FilePorts = { readonly fileText: FileTextPort; readonly path: Pick<PathPort, "join"> };

type Lookup = Parameters<NamedCheckExamplesRepository["read"]>[0];

const taggedExampleSchema = sourceCaseSchema.extend({
  check: z
    .string()
    .refine((text) => mapTextToCheckNames({ text }) !== undefined)
    .optional(),
});

const examplesSchema = z.strictObject({
  flag: z.array(taggedExampleSchema),
  allow: z.array(taggedExampleSchema),
});

export const isAuthoredExamplesSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.input<typeof examplesSchema>>,
  AuthoredExamples
> = true;

type ExamplesDocument = z.output<typeof examplesSchema>;

const malformed = (request: {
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
  const document = parsedJson({ text: read.value });
  if (document.outcome === "failed") {
    return malformed({ path, detail: { kind: "unconverted", text: document.error } });
  }
  const parsed = examplesSchema.safeParse(document.value);
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : malformed({ path, detail: { kind: "unconverted", text: z.prettifyError(parsed.error) } });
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
    return malformed({
      path: request.piece.declarationPath,
      detail: {
        kind: "unconverted",
        text: `${request.check} shares examples without a form on ${ownerAddress}`,
      },
    });
  }
  return { outcome: "ok", value: addresses };
};

const tagProblemIn = (request: {
  readonly document: ExamplesDocument;
  readonly checks: ReadonlySet<string>;
}): string | undefined => {
  const rows = [...request.document.flag, ...request.document.allow];
  const unknown = rows.find(({ check }) => check !== undefined && !request.checks.has(check));
  if (unknown !== undefined) {
    return `example ${unknown.name} names unknown check ${unknown.check}`;
  }
  const untagged =
    request.checks.size > 1 ? rows.find(({ check }) => check === undefined) : undefined;
  return untagged === undefined
    ? undefined
    : `shared example ${untagged.name} requires a check tag`;
};

const mapDocumentToCheckExamples = (request: {
  readonly check: string;
  readonly engine: EngineId;
  readonly piece: NamedPiece;
  readonly document: ExamplesDocument;
  readonly checks: ReadonlySet<string>;
}): Result<NamedCheckExamples, VersionTwoLoadFailure> => {
  const path = request.piece.examplesPath;
  const problem = tagProblemIn(request);
  if (problem !== undefined) {
    return malformed({ path, detail: { kind: "unconverted", text: problem } });
  }
  const fromCheck = ({ check }: { readonly check?: string | undefined }) =>
    check === undefined || check === request.check;
  const examples = clauseCasesSchema.safeParse({
    flag: request.document.flag.filter(fromCheck),
    allow: request.document.allow.filter(fromCheck),
  });
  if (!examples.success) {
    return malformed({
      path,
      detail: { kind: "unconverted", text: z.prettifyError(examples.error) },
    });
  }
  const selected = [...examples.data.flag, ...examples.data.allow];
  const { declared } = request.piece.editions;
  const unsupported = selected.find(
    ({ edition }) => edition !== undefined && !declared.includes(edition),
  );
  if (unsupported !== undefined) {
    return malformed({
      path,
      detail: {
        kind: "unconverted",
        text: `example ${unsupported.name} selects edition ${unsupported.edition} outside the declaration`,
      },
    });
  }
  const unread = EXAMPLE_CONVENTIONS.filter(
    (convention) => !request.piece.conventions.includes(convention),
  ).flatMap((convention) =>
    selected
      .filter((example) => example[convention] !== undefined)
      .map(({ name }) => ({ name, convention })),
  );
  const [first] = unread;
  return first === undefined
    ? {
        outcome: "ok",
        value: {
          piece: mapNamedPieceToCheckPiece({ mechanism: request.engine, piece: request.piece }),
          examples: selected,
        },
      }
    : malformed({
        path,
        detail: {
          kind: "unconverted",
          text: `example ${first.name} declares ${first.convention} its check does not read`,
        },
      });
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
