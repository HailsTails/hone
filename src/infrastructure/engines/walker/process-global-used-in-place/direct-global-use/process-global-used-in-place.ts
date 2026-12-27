import { createConfinementCheck } from "../../runner/pieces/confinement.ts";

const DIALOGS = ["alert", "confirm", "prompt"];

export const check = createConfinementCheck([
  {
    kind: "member",
    receiver: "process",
    members: ["env", "argv", "exit", "on"],
    introducedIn: "1",
  },
  { kind: "member", receiver: "console", members: "all", introducedIn: "1" },
  { kind: "global", name: "globalThis", introducedIn: "1" },
  { kind: "global-call", names: DIALOGS, introducedIn: "2" },
  { kind: "call", receiver: "window", members: DIALOGS, introducedIn: "2" },
]);
