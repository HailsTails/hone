export type Subcommands = readonly [
  "check",
  "project",
  "record-debt",
  "prune-debt",
  "authorise",
  "explain",
  "split-records",
  "upgrade",
];

export type Subcommand = Subcommands[number];

export type ValueOptionNames = readonly [
  "--repo",
  "--base-revision",
  "--target",
  "--pre-push",
  "--report-output",
  "--forfeiture",
  "--typed-checks",
  "--leave",
  "--answers",
  "--file",
  "--outside-party",
  "--target-type",
  "--flagged-name",
  "--pattern",
  "--case",
  "--owes",
  "--why",
  "--because",
  "--evidence",
  "--root-cause",
  "--root-evidence",
  "--readback",
  "--owner",
  "--name",
];

export type ValueOptionName = ValueOptionNames[number];

export type SwitchOptionNames = readonly ["--repoint", "--json"];

export type SwitchOptionName = SwitchOptionNames[number];

export type OptionName = ValueOptionName | SwitchOptionName;

export type ValueOption = {
  readonly takes: "value";
  readonly name: ValueOptionName;
  readonly value: string;
  readonly need: "required" | "optional";
  readonly occurrence: "once" | "repeated";
  readonly summary: string;
};

export type SwitchOption = {
  readonly takes: "nothing";
  readonly name: SwitchOptionName;
  readonly summary: string;
};

export type CommandOption = ValueOption | SwitchOption;
