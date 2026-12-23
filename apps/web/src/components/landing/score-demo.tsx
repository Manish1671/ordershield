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
    <div className="grid w-full grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <ParcelLabel
          name="Asha Verma"
          lines={ADDRESS_LINES[order.address]}
          pin="800020"
          payment={order.payment}
          amount={rupees(order.rupees * 100)}
        />
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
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
      </div>
      <div>
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-[10rem_1fr]">
          <div aria-live="polite">
            <p className="display text-[7.5rem] leading-[0.8] tabular-nums">{score}</p>
            <p className="mt-3">
              <RiskBadge risk={{ score, band }} bandOnly />
            </p>
          </div>
          <ul className="min-h-32">
            {reasons.map((r) => (
              <li key={r.code} className="flex justify-between gap-4 py-1">
                <span className="text-ink-2">{r.message}</span>
                <span className="font-medium tabular-nums">
                  {r.weight > 0 ? `+${r.weight}` : `−${-r.weight}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-6 min-h-[8.5rem] rounded-2xl bg-marigold-block px-6 py-5">
          <p className="display mb-1 text-2xl">{DECISION[evaluation.decision]}</p>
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
      <div className="flex rounded-full bg-track p-1">
        {props.options.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={props.value === value}
            onClick={() => props.onChange(value)}
            className={`h-9 flex-auto whitespace-nowrap rounded-full px-1.5 text-[13px] font-medium transition-colors ${
              props.value === value ? "bg-brand text-white" : "text-ink-2 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
