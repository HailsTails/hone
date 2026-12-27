import { z } from "zod";

import { listedAddressTextSchema } from "./listed-address.ts";

export const settingValuesSchema = z.record(z.string(), z.json());

export const checkSettingsWireSchema = z.record(listedAddressTextSchema, settingValuesSchema);
