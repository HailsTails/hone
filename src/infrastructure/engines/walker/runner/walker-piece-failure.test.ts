import { expect, it } from "vitest";

import {
  createMemberFailure,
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

it("names a piece whose members still carry version 2 names", () => {
  const members = { prepare: () => {} };

  const failure = createMemberFailure({
    pieceRoot: "/team/no-let",
    detail: "invalid",
    members,
    contract: "module-check",
  });

  expect(failure).toEqual({
    outcome: "failed",
    error: {
      kind: "pieces-on-old-names",
      pieces: [
        { pieceRoot: "/team/no-let", renamed: [{ old: "prepare", current: "createCheck" }] },
      ],
    },
  });
});

it("is piece-invalid for members with no version 2 name", () => {
  const members = { other: () => {} };

  const failure = createMemberFailure({
    pieceRoot: "/team/no-let",
    detail: "invalid",
    members,
    contract: "module-check",
  });

  expect(failure).toEqual({
    outcome: "failed",
    error: { kind: "piece-invalid", pieceRoot: "/team/no-let", detail: "invalid" },
  });
});
