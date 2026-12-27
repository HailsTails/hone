import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import { NAME_PART } from "./name-part.ts";

export const folderNameSchema = z.stringFormat<TextForm>("folder-name", NAME_PART);
