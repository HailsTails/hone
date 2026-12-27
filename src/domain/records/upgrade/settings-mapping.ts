import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import { mapCheckToBoundEngines } from "../../language-layer/rule-content.ts";
import type { Check, CheckAddress } from "../../language-layer/symptom-catalogue.ts";
import type { Result } from "../../result.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import {
  type ClauseIndex,
  clauseAddressText,
  createMemberClauseIndex,
  readClauseEntries,
  readClauseEntry,
} from "../../rule-set/upgrade/clause-address.ts";
import type { JsonSettingValues } from "../../settings/clause-settings/json-setting-values.ts";
import { DEFAULT_CONVENTIONS } from "../../settings/conventions.ts";
import type { ListedAddress } from "../../settings/listed-address.ts";
import { reportOutputOfVersionOne } from "../../settings/report-output.ts";
import {
  type CheckState,
  createEslintConfigLookupChoice,
  type GivenCheckSettings,
  type ListedCheck,
  RENAMED_SETTINGS,
  type SettingsFile,
} from "../../settings/settings-file.ts";
import type {
  ClauseChoice,
  ConsumerSelectionFile,
} from "../../settings/upgrade/selection/selection-file.ts";
import { mapClauseToChecks } from "./clause-checks.ts";
import type { UpgradeDrop, UpgradeRefusal, UpgradeRefusals } from "./upgrade-refusal.ts";
import type { VersionOneContent } from "./version-one-clauses.ts";

export type SettingsMappingRequest = {
  readonly selection: ConsumerSelectionFile;
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
};

export type MappedSettings = {
  readonly settings: SettingsFile;
  readonly drops: readonly UpgradeDrop[];
};

type ClauseListing = {
  readonly clause: ClauseAddress;
  readonly listed: readonly ListedCheck[];
  readonly refusals: readonly UpgradeRefusal[];
};

const mapChoiceToState = (request: {
  readonly check: Check;
  readonly choice: ClauseChoice;
}): Result<CheckState, UpgradeRefusal> => {
  const { choice, check } = request;
  if (choice.state !== "run") {
    return { outcome: "ok", value: { state: choice.state } };
  }
  const engines = mapCheckToBoundEngines({ check, engine: choice.mechanism });
  const [engine, ...others] = engines;
  if (engine === undefined) {
    return {
      outcome: "failed",
      error: {
        kind: "no-engine-on-mechanism",
        check: mapCheckToAddressText({ check }),
        mechanism: choice.mechanism,
      },
    };
  }
  return others.length === 0
    ? { outcome: "ok", value: { state: "run", engine: engine.name } }
    : {
        outcome: "failed",
        error: {
          kind: "two-engines-on-mechanism",
          check: mapCheckToAddressText({ check }),
          mechanism: choice.mechanism,
          engines: engines.map(({ name }) => name),
        },
      };
};

const createListedAddress = (request: {
  readonly clause: ClauseAddress;
  readonly check: CheckAddress;
}): ListedAddress => ({
  ruleSet: request.clause.ruleSet,
  check: mapCheckToAddressText({ check: request.check }),
});

const mapClauseToListing = (request: {
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
  readonly clause: ClauseAddress;
  readonly choice: ClauseChoice;
}): ClauseListing => {
  const checks = mapClauseToChecks({
    clauseChecks: request.versionOne.clauseChecks,
    clause: request.clause,
  });
  if (checks.length === 0) {
    return {
      clause: request.clause,
      listed: [],
      refusals: [
        { kind: "clause-without-check", clause: clauseAddressText({ address: request.clause }) },
      ],
    };
  }
  const states = checks.map((check) => ({
    check,
    state: mapChoiceToState({ check, choice: request.choice }),
  }));
  return {
    clause: request.clause,
    listed: states.flatMap(({ check, state }) =>
      state.outcome === "ok"
        ? [{ address: createListedAddress({ clause: request.clause, check }), state: state.value }]
        : [],
    ),
    refusals: states.flatMap(({ state }) => (state.outcome === "failed" ? [state.error] : [])),
  };
};

const versionTwoNameOf = (request: { readonly setting: string }): string =>
  RENAMED_SETTINGS.find(({ pieceName }) => pieceName === request.setting)?.name ?? request.setting;

const renamedValuesOf = (request: { readonly values: JsonSettingValues }): JsonSettingValues =>
  Object.fromEntries(
    Object.entries(request.values).map(([setting, given]) => [
      versionTwoNameOf({ setting }),
      given,
    ]),
  );

const mapSelectionToGivenSettings = (request: {
  readonly selection: ConsumerSelectionFile;
  readonly listings: ClauseIndex<ClauseListing>;
}): readonly GivenCheckSettings[] =>
  readClauseEntries({ index: request.selection.clauseSettings }).flatMap(({ clause, values }) =>
    (readClauseEntry({ index: request.listings, clause })?.listed ?? []).map(({ address }) => ({
      address,
      values: renamedValuesOf({ values }),
    })),
  );

const whyChainDropsOf = (request: {
  readonly selection: ConsumerSelectionFile;
}): readonly UpgradeDrop[] =>
  request.selection.fileExceptionWhyChains === "optional"
    ? [{ kind: "file-exception-why-chains", value: "optional" }]
    : [];

export const mapSelectionToCheckSettings = (
  request: SettingsMappingRequest,
): Result<MappedSettings, UpgradeRefusals> => {
  const { selection } = request;
  const listings = readClauseEntries({ index: selection.clauses }).map(({ clause, choice }) =>
    mapClauseToListing({
      versionOne: request.versionOne,
      clause,
      choice,
    }),
  );
  const [refusal, ...refusals] = listings.flatMap((listing) => listing.refusals);
  if (refusal !== undefined) {
    return { outcome: "failed", error: [refusal, ...refusals] };
  }
  return {
    outcome: "ok",
    value: {
      settings: {
        exclude: selection.exclude,
        ruleSets: selection.ruleSets.map(([name, location]) => ({ name, location })),
        checks: listings.flatMap((listing) => listing.listed),
        checkSettings: mapSelectionToGivenSettings({
          selection,
          listings: createMemberClauseIndex({ members: listings }),
        }),
        forfeiture: selection.assessment.forfeiture,
        forfeitureOverrides: [],
        reportOutput: reportOutputOfVersionOne({ output: selection.reportOutput }),
        checkEditions: selection.checkEditions,
        eslintConfigLookup: createEslintConfigLookupChoice({
          declared: selection.eslintConfigLookup,
        }),
        eslintConfigRoots: selection.eslintConfigRoots,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
      drops: whyChainDropsOf({ selection }),
    },
  };
};
