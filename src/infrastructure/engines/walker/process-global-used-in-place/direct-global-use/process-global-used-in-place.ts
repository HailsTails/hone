import { createConfinementCheck } from "../../runner/pieces/confinement.ts";

const DIALOGS = ["alert", "confirm", "prompt"];

const FIRST_PROCESS_MEMBERS = ["env", "argv", "exit", "on"];

export const check = createConfinementCheck([
  {
    kind: "member",
    receiver: "process",
    members: FIRST_PROCESS_MEMBERS,
    introducedIn: "1",
  },
  {
    kind: "member",
    receiver: "process",
    members: { except: FIRST_PROCESS_MEMBERS },
    introducedIn: "3",
  },
  { kind: "member", receiver: "console", members: "all", introducedIn: "1" },
  { kind: "global", name: "globalThis", introducedIn: "1" },
  { kind: "global-call", names: DIALOGS, introducedIn: "2" },
  { kind: "call", receiver: "window", members: DIALOGS, introducedIn: "2" },
]);
