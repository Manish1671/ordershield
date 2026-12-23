"use client";

import { type ReactNode, useState } from "react";
import { rupees } from "../../lib/format";
import { describeAction } from "../../lib/rule-text";
import { type DemoOrder, scoreDemo } from "../../lib/score-demo";
import { ParcelLabel } from "../parcel-label";
import { RiskBadge } from "../ui";

const ADDRESS_LINES = {
  complete: ["House 14, Lane 3, Kankarbagh", "Patna, Bihar"],
  landmark: ["Near hanuman mandir", "Patna, Bihar"],
};

const DECISION = {
  APPROVE: "Ship it. Nothing to check.",
  AWAIT_CUSTOMER: "Check with the customer first",
  HOLD: "Hold for review",
  CANCEL: "Cancel",
};

/** Change an order and watch its score. Runs the real points and the real rules engine. */
export function ScoreDemo() {
  const [order, setOrder] = useState<DemoOrder>({
    payment: "COD",
    address: "landmark",
    history: "refused",
    rupees: 6999,
  });
  const { score, band, reasons, evaluation } = scoreDemo(order);
  const set = (patch: Partial<DemoOrder>) => setOrder((o) => ({ ...o, ...patch }));
  const steps = evaluation.actions.filter((a) => a.execute);

  return (
    <div className="flex w-full flex-col gap-3">
      <ParcelLabel
        name="Asha Verma"
        lines={ADDRESS_LINES[order.address]}
        pin="800020"
        payment={order.payment}
        amount={rupees(order.rupees * 100)}
      />
      <div className="rounded-xl bg-surface p-5 text-ink shadow-pop">
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Choice
            label="Payment"
            value={order.payment}
            options={[
              ["COD", "COD"],
              ["PREPAID", "Prepaid"],
            ]}
            onChange={(payment) => set({ payment })}
          />
          <Choice
            label="Address"
            value={order.address}
            options={[
              ["landmark", "Landmark only"],
              ["complete", "Complete"],
            ]}
            onChange={(address) => set({ address })}
          />
          <Choice
            label="Earlier orders"
            value={order.history}
            options={[
              ["refused", "Refused"],
              ["new", "None"],
              ["accepted", "Accepted"],
            ]}
            onChange={(history) => set({ history })}
          />
          <Choice
            label="Order value"
            value={order.rupees}
            options={[
              [1299, "₹1,299"],
              [3499, "₹3,499"],
              [6999, "₹6,999"],
            ]}
            onChange={(value) => set({ rupees: value })}
          />
        </div>
        <div className="mt-5 grid gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-[9rem_1fr]">
          <div aria-live="polite">
            <p className="display text-[4.5rem] leading-[0.8] tabular-nums">{score}</p>
            <p className="mt-3">
              <RiskBadge risk={{ score, band }} bandOnly />
            </p>
          </div>
          <ul className="min-h-24 text-sm">
            {reasons.map((r) => (
              <li key={r.code} className="flex justify-between gap-4 py-0.5">
                <span className="text-ink-2">{r.message}</span>
                <span className="font-medium tabular-nums">
                  {r.weight > 0 ? `+${r.weight}` : `−${-r.weight}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-4 min-h-[5.6rem] rounded-lg bg-inset px-4 py-3 text-sm">
          <p className="font-semibold">{DECISION[evaluation.decision]}</p>
          {steps.map((s) => (
            <p key={s.action.type} className="text-ink-2">
              {describeAction(s.action)}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

function Choice<T extends string | number>(props: {
  label: string;
  value: T;
  options: [T, ReactNode][];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={props.label}>
      <p className="mb-1.5 text-[13px] text-ink-3">{props.label}</p>
      <div className="flex rounded-lg bg-track p-0.5">
        {props.options.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={props.value === value}
            onClick={() => props.onChange(value)}
            className={`h-9 flex-auto whitespace-nowrap rounded-md px-1.5 text-[13px] font-medium transition-colors ${
              props.value === value ? "bg-raised text-ink shadow-card" : "text-ink-2 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
