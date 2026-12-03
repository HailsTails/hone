import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { UnavailablePeers } from "./runner-failure-types.ts";

export type UnavailableCheck = {
  readonly check: CheckAddressText;
  readonly peers: UnavailablePeers;
};
