import { expect, it } from "vitest";

import {
  createOldNamesFailures,
  createPieceInvalidFailure,
  createPiecesOnOldNamesFailure,
} from "./walker-piece-failure.ts";

it("is piece-invalid for the piece root with the detail", () => {
  const request = { pieceRoot: "/team/no-let", detail: "broke" };

  const failure = createPieceInvalidFailure(request);

  expect(failure).toEqual({
    outcome: "failed",
    error: { kind: "piece-invalid", pieceRoot: "/team/no-let", detail: "broke" },
  });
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
