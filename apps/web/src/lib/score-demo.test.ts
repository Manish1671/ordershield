import { describe, expect, it } from "vitest";
import { ADDRESS_QUALITY, type DemoOrder, scoreDemo } from "./score-demo";
import recorded from "./score-demo.fixture.json";

describe("landing page score demo", () => {
  it("matches the risk service's rules-v1 answer for every combination", () => {
    expect(recorded).toHaveLength(36);
    for (const { payment, address, history, rupees, ...answer } of recorded) {
      const order = { payment, address, history, rupees } as DemoOrder;
      const { score, band, reasons } = scoreDemo(order);
      expect(
        {
          score,
          band,
          quality: ADDRESS_QUALITY[order.address],
          reasons: Object.fromEntries(reasons.map((r) => [r.code, r.weight])),
        },
        JSON.stringify(order),
      ).toEqual(answer);
    }
  });

  it("shows what the starting rules do with a risky order", () => {
    const risky = scoreDemo({
      payment: "COD",
      address: "landmark",
      history: "refused",
      rupees: 6999,
    });
    expect(risky.band).toBe("HIGH");
    expect(risky.evaluation.decision).toBe("AWAIT_CUSTOMER");
    const safe = scoreDemo({
      payment: "PREPAID",
      address: "complete",
      history: "accepted",
      rupees: 1299,
    });
    expect(safe).toMatchObject({ score: 0, evaluation: { decision: "APPROVE" } });
  });
});
