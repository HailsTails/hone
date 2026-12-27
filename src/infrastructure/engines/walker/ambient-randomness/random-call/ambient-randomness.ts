import { createConfinementCheck } from "../../runner/pieces/confinement.ts";

export const check = createConfinementCheck([
  { kind: "call", receiver: "Math", members: ["random"], introducedIn: "1" },
  {
    kind: "call",
    receiver: "crypto",
    members: ["randomUUID", "getRandomValues"],
    introducedIn: "1",
  },
]);
