import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { CheckSettingKind } from "../rule-set/authored-rule-set-types.ts";

export type PieceFailure =
  | { readonly kind: "piece-invalid"; readonly pieceRoot: string; readonly detail: string }
  | {
      readonly kind: "setting-undeclared";
      readonly pieceRoot: string;
      readonly check: CheckAddressText;
      readonly settingKind: CheckSettingKind;
      readonly setting: string;
    }
  | {
      readonly kind: "setting-kind-undeclared";
      readonly pieceRoot: string;
      readonly check: CheckAddressText;
      readonly settingKind: CheckSettingKind;
      readonly setting: string;
    }
  | {
      readonly kind: "setting-kind-unknown";
      readonly pieceRoot: string;
      readonly check: CheckAddressText;
      readonly setting: string;
    }
  | { readonly kind: "file-unreadable"; readonly file: RepoPath; readonly detail: string }
  | { readonly kind: "file-unparseable"; readonly file: RepoPath; readonly detail: string };
