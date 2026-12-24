import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { UpgradeCarriedOver } from "../../../application/ports/upgrade/upgrade-carried-over.ts";
import { mapCheckToAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { RecordLine } from "../../../domain/records/upgrade/records-mapping.ts";
import type { UpgradeDrop } from "../../../domain/records/upgrade/upgrade-refusal.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { clauseAddressText } from "../../../domain/rule-set/clause-address.ts";
import { RULE_SET_NAMES_SEGMENTS } from "../../../domain/rule-set/version-one-names-location.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { CommandOutcome } from "../../command-line/outcomes/command-outcome.ts";
import {
  debtOutcomeLine,
  prunedDebtLine,
  prunedRecordLine,
  mapRecountedToLine,
} from "../records/record-command-lines.ts";
import { recordSubjectText } from "../records/record-lines.ts";
import { mapRemovedExcludeToLine } from "../settings/exclude-lines.ts";
import { mapRemovedFixtureToLine } from "../settings/fixture-lines.ts";

const NOTHING_TO_UPGRADE: CommandOutcome = {
  code: 0,
  text: "nothing to upgrade: the settings and rule sets already hold this version's format\n",
};

const LAYERS_LIST_WRITTEN: CommandOutcome = {
  code: 0,
  text: `rewrote layers in ${SETTINGS_FILE_NAME} from the earlier object form, with no change in meaning; commit what it wrote\n`,
};

const shownOf = (request: {
  readonly path: Pick<PathPort, "relative">;
  readonly repoRoot: AbsolutePath;
  readonly target: AbsolutePath;
}): string => {
  const location = request.path.relative({ from: request.repoRoot, to: request.target });
  return location.relation === "within-root" ? location.path : request.target;
};

export const mapVersionTwoUpgradeToOutcome = (request: {
  readonly layers: "unchanged" | "rewritten";
  readonly moved: readonly AbsolutePath[];
  readonly repoRoot: AbsolutePath;
  readonly path: Pick<PathPort, "relative">;
}): CommandOutcome => {
  if (request.layers === "unchanged" && request.moved.length === 0) {
    return NOTHING_TO_UPGRADE;
  }
  const layers = request.layers === "rewritten" ? LAYERS_LIST_WRITTEN.text : "";
  const moved =
    request.moved.length === 0
      ? ""
      : [
          ...request.moved.map((target) => `wrote ${shownOf({ ...request, target })}\n`),
          "moved the rule set items above into this version's files, with no change in meaning; commit what it wrote\n",
        ].join("");
  return { code: 0, text: `${layers}${moved}` };
};

const SEPARATE_WORDS = /\s+/;

const mapTextToOneLine = (request: { readonly text: string }): string =>
  request.text.trim().split(SEPARATE_WORDS).join(" ");

const recordLineOf = (request: { readonly record: RecordLine }): string => {
  const { record } = request;
  const clause = clauseAddressText({ address: record.clause });
  switch (record.newKind) {
    case "debt-by-file":
      return `${record.recordKind} ${clause} -> debt for each file with a finding; owner: ${mapTextToOneLine({ text: record.owner })}; reason: ${mapTextToOneLine({ text: record.reason })}`;
    case "not-carried":
      return `${record.recordKind} ${clause} ${record.file} -> nothing it answers; not carried`;
    case "debt":
    case "authorised-location": {
      const party = record.outsideParty === undefined ? "" : ` for ${record.outsideParty}`;
      return `${record.recordKind} ${clause} ${record.file} -> ${record.newKind} ${mapCheckToAddressText({ check: record.check })}${party}`;
    }
  }
};

const carriedLinesOf = (request: { readonly records: readonly RecordLine[] }): readonly string[] =>
  request.records.flatMap((record) =>
    "holding" in record && record.holding === "carried"
      ? [`carried ${mapCheckToAddressText({ check: record.check })} ${record.file}`]
      : [],
  );

const countWrittenRecords = (request: { readonly records: readonly RecordLine[] }): number =>
  request.records.filter((record) => "holding" in record).length;

const mapCommandsDoneToLines = (request: {
  readonly carried: UpgradeCarriedOver;
}): readonly string[] => {
  const { records, commandsDone } = request.carried;
  const recordedDebt = commandsDone.recordedDebt.filter(({ effect }) => effect === "recorded");
  return [
    ...commandsDone.removedCarried.map(
      ({ record }) => `removed ${recordSubjectText({ record })}: it answers nothing`,
    ),
    ...recordedDebt.map((outcome) => debtOutcomeLine({ outcome })),
    ...commandsDone.prunedDebt.map((pruned) => prunedDebtLine({ pruned })),
    ...commandsDone.prunedRecords.map((stale) => prunedRecordLine({ stale })),
    ...commandsDone.recountedDebt.map((recounted) => mapRecountedToLine({ recounted })),
    ...commandsDone.prunedExcludes.map((exclude) => mapRemovedExcludeToLine({ exclude })),
    ...commandsDone.prunedFixtures.map((fixture) => mapRemovedFixtureToLine({ fixture })),
    ...commandsDone.projected.map((file) => `projected ${file}`),
    `upgrade: records written ${countWrittenRecords({ records })}, carried records removed ${commandsDone.removedCarried.length}, debt recorded ${recordedDebt.length}, debt pruned ${commandsDone.prunedDebt.length}, debt recounted ${commandsDone.recountedDebt.length}; this version's check passes`,
  ];
};

const mapDropToLine = (request: { readonly drop: UpgradeDrop }): string => {
  switch (request.drop.kind) {
    case "file-exception-why-chains":
      return `dropped fileExceptionWhyChains "${request.drop.value}": version 2 has no setting for it`;
  }
};

const NAMES_FILE_END = `/${RULE_SET_NAMES_SEGMENTS.join("/")}`;

const createNamesLines = (request: { readonly written: readonly RepoPath[] }): readonly string[] =>
  request.written
    .filter((file) => `/${file}`.endsWith(NAMES_FILE_END))
    .map(
      (file) =>
        `keep ${file} until the upgrade is on your main branch, then you can delete it: until then the check judges carried records by it`,
    );

export const mapCarriedToUpgradeOutcome = (request: {
  readonly carried: UpgradeCarriedOver;
  readonly repoRoot: AbsolutePath;
  readonly path: Pick<PathPort, "relative">;
}): CommandOutcome => {
  const { carried, repoRoot, path } = request;
  const removed = [...carried.removed.files, ...carried.removed.folders];
  return {
    code: 0,
    text: [
      "upgraded from version 1",
      ...carried.written.map((file) => `wrote ${file}`),
      ...carried.replaced.map((file) => `rewrote ${file}`),
      ...removed.map((target) => `removed ${shownOf({ path, repoRoot, target })}`),
      ...carried.records.map((record) => recordLineOf({ record })),
      ...carriedLinesOf({ records: carried.records }),
      ...carried.mentions.map(({ file, line }) => `mention ${file}:${line}`),
      ...carried.unread.map(({ file, detail }) => `mention-unread ${file} ${detail}`),
      ...createNamesLines({ written: carried.written }),
      ...carried.drops.map((drop) => mapDropToLine({ drop })),
      ...mapCommandsDoneToLines({ carried }),
    ]
      .map((line) => `${line}\n`)
      .join(""),
  };
};
