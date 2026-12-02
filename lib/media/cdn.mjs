/** @param {string | undefined} value */
export function mediaCdnOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.port && !url.username && !url.password &&
        url.pathname === "/" && !url.search && !url.hash && url.hostname.includes(".")) {
      return url.origin;
    }
  } catch {
    // The enabled application reports invalid media configuration.
  }
  return null;
}
