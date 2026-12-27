import { assert, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { walkerPieceSettingsSchema } from "./pieces/walker-check-schema.ts";
import {
  createOldNamesFailures,
  createPieceInvalidFailure,
  createPiecesOnOldNamesFailure,
  createPieceThrewFailure,
  mapPieceFailureToRunnerFailure,
  readPieceAnswer,
} from "./walker-piece-failure.ts";

it("is piece-invalid for the piece root with the fault", () => {
  const request = {
    pieceRoot: "/team/no-let",
    fault: { kind: "typed-answer-without-types" },
  } as const;

  const failure = createPieceInvalidFailure(request);

  expect(failure).toEqual({
    outcome: "failed",
    error: {
      kind: "piece-invalid",
      pieceRoot: "/team/no-let",
      detail: { kind: "typed-answer-without-types" },
    },
  });
});

it("passes on the message a piece threw as the piece's own text", () => {
  const request = { pieceRoot: "/team/no-let", thrown: new TypeError("cannot read node") };

  const failure = createPieceThrewFailure(request);

  expect(failure).toEqual({
    outcome: "failed",
    error: {
      kind: "piece-invalid",
      pieceRoot: "/team/no-let",
      detail: { kind: "piece-text", text: "cannot read node" },
    },
  });
});

it("passes on a thrown value that is no error as its text", () => {
  const request = { pieceRoot: "/team/no-let", thrown: 42 };

  const failure = createPieceThrewFailure(request);

  expect(failure).toEqual({
    outcome: "failed",
    error: {
      kind: "piece-invalid",
      pieceRoot: "/team/no-let",
      detail: { kind: "piece-text", text: "42" },
    },
  });
});

it("keeps an answer that fits its contract's schema", () => {
  const request = {
    pieceRoot: "/team/no-let",
    contract: "hits",
    schema: walkerPieceSettingsSchema,
    answer: { module: "cast-expressions.ts" },
  } as const;

  const answer = readPieceAnswer(request);

  expect(answer).toEqual({ outcome: "ok", value: { module: "cast-expressions.ts" } });
});

it("refuses an answer outside its contract's schema, naming the contract and each refused field", () => {
  const request = {
    pieceRoot: "/team/no-let",
    contract: "observers",
    schema: walkerPieceSettingsSchema,
    answer: { module: 1 },
  } as const;

  const answer = readPieceAnswer(request);

  expect(answer).toEqual({
    outcome: "failed",
    error: {
      kind: "piece-invalid",
      pieceRoot: "/team/no-let",
      detail: {
        kind: "walker-answer-refused",
        contract: "observers",
        fields: [
          {
            kind: "field-refused",
            path: ["module"],
            refusal: { kind: "wrong-type", type: "string" },
          },
        ],
      },
    },
  });
});

it("passes on what a piece says is wrong with it as the piece's own text", () => {
  const failure = mapPieceFailureToRunnerFailure({
    kind: "piece-invalid",
    pieceRoot: "/team/no-let",
    detail: "the banned list is empty",
  });

  expect(failure).toEqual({
    kind: "piece-invalid",
    pieceRoot: "/team/no-let",
    detail: { kind: "piece-text", text: "the banned list is empty" },
  });
});

it("passes on a file a piece could not read unchanged", () => {
  const file = createRepoPath("src/alpha.ts");
  assert(file.outcome === "ok");
  const unreadable = { kind: "file-unreadable", file: file.value, detail: "EACCES" } as const;

  const failure = mapPieceFailureToRunnerFailure(unreadable);

  expect(failure).toBe(unreadable);
});

it("names each piece root once, in first-seen order, with its renamed members unioned", () => {
  const pieces = [
    { pieceRoot: "/team/no-let", renamed: [{ old: "enter", current: "readNode" }] },
    { pieceRoot: "/team/banned-forms", renamed: [{ old: "begin", current: "createObservers" }] },
    {
      pieceRoot: "/team/no-let",
      renamed: [
        { old: "enter", current: "readNode" },
        { old: "leave", current: "readNodeEnd" },
      ],
    },
  ];

  const failure = createPiecesOnOldNamesFailure({ pieces });

  expect(failure).toEqual({
    outcome: "failed",
    error: {
      kind: "pieces-on-old-names",
      pieces: [
        {
          pieceRoot: "/team/no-let",
          renamed: [
            { old: "enter", current: "readNode" },
            { old: "leave", current: "readNodeEnd" },
          ],
        },
        {
          pieceRoot: "/team/banned-forms",
          renamed: [{ old: "begin", current: "createObservers" }],
        },
      ],
    },
  });
});

it("names a piece whose members still carry version 2 names, beside version 3 names too", () => {
  const members = { prepare: () => {}, createPreparedCheck: () => {} };

  const failures = createOldNamesFailures({
    pieceRoot: "/team/no-let",
    members,
    contract: "module-check",
  });

  expect(failures).toEqual([
    {
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: "/team/no-let",
            renamed: [{ old: "prepare", current: "createPreparedCheck" }],
          },
        ],
      },
    },
  ]);
});

it("names no failure for members with no version 2 name", () => {
  const members = { createPreparedCheck: () => {} };

  const failures = createOldNamesFailures({
    pieceRoot: "/team/no-let",
    members,
    contract: "module-check",
  });

  expect(failures).toEqual([]);
});
