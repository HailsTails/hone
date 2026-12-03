import type { Branded } from "../../repository/branded.ts";

export type PackageName = Branded<string, "PackageName">;

const PACKAGE_NAME = /^(?:@[A-Za-z0-9][A-Za-z0-9._~-]*\/)?[A-Za-z0-9][A-Za-z0-9._~-]*$/;

export const isPackageName = (text: string): text is PackageName => PACKAGE_NAME.test(text);
