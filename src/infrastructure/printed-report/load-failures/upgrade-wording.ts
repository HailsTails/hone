export type UpgradeWording = { readonly upgradeCommand: string | undefined };

export const mapUpgradeWordingToCommand = (request: UpgradeWording): string =>
  request.upgradeCommand ?? "hone upgrade";
