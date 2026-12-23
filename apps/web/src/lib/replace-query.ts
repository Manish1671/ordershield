/**
 * Changes the filters in the address bar of the page already open. Next.js keeps useSearchParams in
 * step with it, without a trip to the server.
 */
export const replaceQuery = (url: string) => window.history.replaceState(null, "", url);
