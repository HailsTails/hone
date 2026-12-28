import { TEXT_FORMS, type TextForm } from "../../../domain/json-values/field-refused.ts";
import {
  VERSION_ONE_TEXT_FORMS,
  type VersionOneTextForm,
} from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import { createDocumentFieldsReader } from "../../content-files/document-fields.ts";

export const readVersionOneDocumentFields = createDocumentFieldsReader<
  TextForm | VersionOneTextForm
>({ forms: [...TEXT_FORMS, ...VERSION_ONE_TEXT_FORMS] });
