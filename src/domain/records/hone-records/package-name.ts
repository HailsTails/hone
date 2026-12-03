const PACKAGE_NAME = /^(?:@[A-Za-z0-9][A-Za-z0-9._~-]*\/)?[A-Za-z0-9][A-Za-z0-9._~-]*$/;

export const isPackageName = (text: string): boolean => PACKAGE_NAME.test(text);
