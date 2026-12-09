/**
 * URL helpers for the app's routes: "/screen" or "/screen/record", for example /material-issue/batch-123
 */
export const screenPath = (screen: string, record?: string) =>
  record ? `/${screen}/${encodeURIComponent(record)}` : `/${screen}`;

/**
 * Links saved before the move to clean URLs look like "/#screen/record".
 * Rewrite them in place so old bookmarks keep working. Must run before the router reads the URL.
 */
export const redirectLegacyHashUrl = () => {
  const match = window.location.hash.match(/^#\/?([a-z-]+(?:\/[^/?#]+)?)$/);
  if (match && window.location.pathname === '/') {
    window.history.replaceState(null, '', `/${match[1]}`);
  }
};
