import { afterEach, describe, expect, it, vi } from "vitest";
import { authedFetch } from "./api";

/** An API whose refresh token works once, like the real one. */
function fakeApi({ refreshWorks }: { refreshWorks: boolean }) {
  let signedIn = false;
  let refreshes = 0;
  const fetchMock = vi.fn(async (url: string) => {
    await Promise.resolve();
    if (!url.endsWith("/auth/refresh")) return new Response(null, { status: signedIn ? 200 : 401 });
    refreshes += 1;
    signedIn = refreshWorks && refreshes === 1;
    return new Response(null, { status: signedIn ? 200 : 401 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { refreshes: () => refreshes };
}

afterEach(() => vi.unstubAllGlobals());

describe("authedFetch", () => {
  it("refreshes once when several requests find the session expired", async () => {
    const api = fakeApi({ refreshWorks: true });
    const results = await Promise.all(["/a", "/b", "/c"].map((p) => authedFetch(p)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(api.refreshes()).toBe(1);
  });

  it("returns the 401 when the session is really gone", async () => {
    fakeApi({ refreshWorks: false });
    expect((await authedFetch("/a")).status).toBe(401);
  });
});
