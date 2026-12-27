export const mapVersionToManifestField = (request: { readonly version: string }): string =>
  `"version": ${JSON.stringify(request.version)}`;
