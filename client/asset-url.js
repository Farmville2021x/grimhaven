// Prefix immutable files with /v/<id>/ so a new deploy is a new URL.
// The page sets GRIM_ASSET_V before any module runs. Tests leave it unset.

export function assetUrl(url) {
  if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) return url;
  const version = typeof globalThis !== "undefined" ? globalThis.GRIM_ASSET_V : "";
  if (!version) return url;
  if (url.startsWith(`/v/${version}/`)) return url;
  const abs = url.startsWith("/") ? url : `/${url}`;
  return `/v/${version}${abs}`;
}
