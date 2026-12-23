import { describe, expect, it } from "vitest";
import { externalIdFor } from "./generator";
import { decideResponse, openLinks, respondToLinks } from "./respond";

const ids = Array.from({ length: 2000 }, (_, i) => externalIdFor(5, i));
const find = (test: (d: NonNullable<ReturnType<typeof decideResponse>>) => boolean) =>
  ids.find((id) => test(decideResponse(id)!))!;

/** A fake public API for one link; records the calls made to it. */
function fakeApi(view: Record<string, unknown>, afterAddress = "OPEN") {
  const calls: string[] = [];
  const fetchFn = (async (url: URL, init?: RequestInit) => {
    const path = url.pathname.replace("/public/verifications/tok", "");
    calls.push(`${init?.method ?? "GET"} ${path}`);
    const body =
      path === "/pay"
        ? { provider: "mock", providerOrderId: "mock_1" }
        : path === "/address"
          ? { ...view, status: afterAddress }
          : view;
    return new Response(JSON.stringify(body));
  }) as typeof fetch;
  return { calls, fetchFn };
}
const view = {
  status: "OPEN",
  requiresAddressFix: false,
  prepaidDiscountPaise: null,
  paidPaise: null,
  address: { line1: "ghar", city: "Pune", state: "Maharashtra", pincode: "411001" },
};
const run = (id: string, api: ReturnType<typeof fakeApi>) =>
  respondToLinks("http://api.test", new Map([[id, "tok"]]), 1, api.fetchFn);

describe("synthetic customer responses", () => {
  it("are deterministic, follow the persona and skip foreign orders", () => {
    expect(decideResponse(ids[0]!)).toEqual(decideResponse(ids[0]!));
    expect(decideResponse("shopify-1")).toBeNull();
    const rate = (persona: string) => {
      const all = ids.map((id) => decideResponse(id)!).filter((d) => d.persona === persona);
      return all.filter((d) => d.action === "accept").length / all.length;
    };
    expect(rate("genuine")).toBeGreaterThan(rate("impulsive"));
    expect(rate("impulsive")).toBeGreaterThan(rate("prankster"));
  });

  it("confirms, cancels or ignores", async () => {
    const accept = fakeApi(view);
    expect(
      await run(
        find((d) => d.action === "accept"),
        accept,
      ),
    ).toMatchObject({ confirmed: 1 });
    expect(accept.calls).toEqual(["GET ", "POST /confirm"]);
    const cancel = fakeApi(view);
    expect(
      await run(
        find((d) => d.action === "cancel"),
        cancel,
      ),
    ).toMatchObject({ cancelled: 1 });
    const ignore = fakeApi(view);
    expect(
      await run(
        find((d) => d.action === "ignore"),
        ignore,
      ),
    ).toMatchObject({ ignored: 1 });
    expect(ignore.calls).toEqual([]);
  });

  it("fixes the address, then pays online when offered", async () => {
    const api = fakeApi({ ...view, requiresAddressFix: true, prepaidDiscountPaise: 5000 });
    const s = await run(
      find((d) => d.action === "accept" && d.paysOnline),
      api,
    );
    expect(s).toMatchObject({ addressFixed: 1, paidOnline: 1, confirmed: 0, failed: 0 });
    expect(api.calls).toEqual(["GET ", "POST /address", "POST /pay", "POST /pay/mock"]);
  });

  it("does not confirm twice when saving the address closed the link", async () => {
    const api = fakeApi({ ...view, requiresAddressFix: true }, "ADDRESS_UPDATED");
    await run(
      find((d) => d.action === "accept"),
      api,
    );
    expect(api.calls).toEqual(["GET ", "POST /address"]);
  });

  it("leaves closed links alone", async () => {
    const api = fakeApi({ ...view, status: "EXPIRED" });
    const s = await run(
      find((d) => d.action === "accept"),
      api,
    );
    expect(s).toMatchObject({ alreadyClosed: 1, confirmed: 0 });
  });

  it("waits as long as the API asks when it is rate limited", async () => {
    const api = fakeApi(view);
    let limited = 2;
    const waits: number[] = [];
    const fetchFn = ((url: URL, init?: RequestInit) =>
      limited-- > 0
        ? Promise.resolve(new Response("", { status: 429, headers: { "retry-after": "7" } }))
        : api.fetchFn(url, init)) as typeof fetch;
    const id = find((d) => d.action === "accept");
    const s = await respondToLinks(
      "http://api.test",
      new Map([[id, "tok"]]),
      1,
      fetchFn,
      async (ms) => waits.push(ms),
    );
    expect(s).toMatchObject({ confirmed: 1, failed: 0 });
    expect(waits).toEqual([7000, 7000]);
  });

  it("reads the newest link per order from the outbox", async () => {
    const outbox = [
      { body: "Reminder http://x/v/new-token now", order: { externalId: "A" } },
      { body: "Hi http://x/v/old-token now", order: { externalId: "A" } },
    ];
    const fetchFn = (async (url: URL) =>
      new Response(JSON.stringify(url.pathname === "/messages" ? outbox : {}))) as typeof fetch;
    expect(await openLinks("http://api.test", "e", "p", fetchFn)).toEqual(
      new Map([["A", "new-token"]]),
    );
  });
});
