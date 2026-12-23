"use client";

import { Check, MapPin } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { rupees } from "../../lib/format";
import { type DemoOrder, scoreDemo } from "../../lib/score-demo";
import { Parcel, Stamp } from "../parcel";
import { ParcelLabel } from "../parcel-label";
import { Tween } from "../tween";
import { RiskBadge } from "../ui";

const LANDMARK = ["Near hanuman mandir", "Patna, Bihar"];
const COMPLETE = ["House 14, Lane 3, Kankarbagh", "Near Hanuman Mandir, Patna"];

const PRICE = 6999;
/** The starting rules offer 5% off for paying online, at most ₹150. */
const DISCOUNT = 150;

const risky: DemoOrder = {
  payment: "COD",
  address: "landmark",
  history: "refused",
  rupees: PRICE,
};
const before = scoreDemo(risky);
const fixed = scoreDemo({ ...risky, address: "complete" });
const after = scoreDemo({ ...risky, address: "complete", payment: "PREPAID" });

const STOPS: { title: string; text: string; turn: number }[] = [
  {
    title: "An order comes in",
    text: "₹6,999, cash on delivery, and an address that is only a landmark. Your store sends it over the moment it is placed.",
    turn: -32,
  },
  {
    title: "It gets a score, with reasons",
    text: "Not a black box. Each signal adds or removes points, and you can read every one of them.",
    turn: -10,
  },
  {
    title: "The customer fixes the address",
    text: "Only doubtful orders get a message. The page asks for exactly what is missing, in English or Hindi, and the label is corrected before you print it.",
    turn: 24,
  },
  {
    title: "Cash becomes prepaid",
    text: "A small discount for paying online. Once it is paid, there is nothing left to refuse at the door.",
    turn: -14,
  },
  {
    title: "It ships, and stays shipped",
    text: "The delivery is remembered, so the next order from this customer and this PIN code is scored with better information.",
    turn: 30,
  },
];

/** Scroll-told story: the text moves past a parcel that changes at every stop. */
export function Journey() {
  const [stop, setStop] = useState(0);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const items = [...(list.current?.children ?? [])];
    // The stop crossing a line a little below the middle of the screen is the current one.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setStop(items.indexOf(e.target));
      },
      { rootMargin: "-62% 0px -37% 0px" },
    );
    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-x-12">
      <div className="sticky top-0 z-10 -mx-5 grid h-[54svh] place-items-center overflow-hidden border-b border-line bg-bg px-5 sm:-mx-8 lg:order-2 lg:mx-0 lg:h-screen lg:overflow-visible lg:border-0 lg:px-0">
        <Scene stop={stop} />
      </div>
      <ol ref={list} className="lg:order-1 lg:pb-[20vh]">
        {STOPS.map((s, i) => (
          <li
            key={s.title}
            aria-current={i === stop ? "step" : undefined}
            className="flex min-h-[52svh] flex-col justify-center py-10 lg:min-h-[78vh]"
          >
            <span
              aria-hidden="true"
              className={`mb-5 h-1 rounded-full transition-[width,background-color] duration-500 ${i === stop ? "w-20 bg-brand" : "w-8 bg-line-strong"}`}
            />
            <h3 className="display text-3xl leading-[1.05] sm:text-4xl">{s.title}</h3>
            <p className="mt-3 max-w-[44ch] text-lg leading-relaxed text-ink-2">{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Scene({ stop }: { stop: number }) {
  const prepaid = stop >= 3;
  const complete = stop >= 2;
  const result = prepaid ? after : complete ? fixed : before;
  return (
    <div className="relative [--parcel:300] sm:[--parcel:400] lg:[--parcel:440] xl:[--parcel:480]">
      <Parcel turn={STOPS[stop]!.turn}>
        <div className="relative w-[88%] origin-center">
          <ParcelLabel
            onBox
            name="Asha Verma"
            lines={complete ? COMPLETE : LANDMARK}
            pin="800020"
            payment={prepaid ? "PREPAID" : "COD"}
            amount={rupees((prepaid ? PRICE - DISCOUNT : PRICE) * 100)}
          />
          {stop === 1 && (
            <Stamp tone="red" className="bottom-[4%] right-[5%]">
              Check first
            </Stamp>
          )}
          {stop === 3 && (
            <Stamp tone="blue" className="bottom-[5%] right-[4%]" angle={-6}>
              Paid online
            </Stamp>
          )}
          {stop === 4 && (
            <Stamp tone="green" className="bottom-[5%] right-[6%]" angle={-11}>
              Delivered
            </Stamp>
          )}
        </div>
      </Parcel>

      {stop >= 1 && (
        <Note className="-top-24 left-0 sm:-top-32 lg:-left-6">
          <p className="flex items-center gap-3">
            <span className="display text-5xl leading-none tabular-nums">
              <Tween value={result.score} />
            </span>
            <RiskBadge risk={result} bandOnly />
          </p>
          {stop === 1 && (
            <ul className="mt-3 hidden w-60 text-[13px] sm:block">
              <li className="flex justify-between py-0.5">
                <span className="text-ink-2">Every order starts at</span>
                <span className="font-medium tabular-nums">
                  {before.score - before.reasons.reduce((n, r) => n + r.weight, 0)}
                </span>
              </li>
              {before.reasons.map((r, i) => (
                <li
                  key={r.code}
                  className="rise-in flex justify-between py-0.5"
                  style={{ animationDelay: `${150 + i * 90}ms` }}
                >
                  <span className="text-ink-2">{r.message}</span>
                  <span className="font-medium tabular-nums">+{r.weight}</span>
                </li>
              ))}
            </ul>
          )}
        </Note>
      )}
      {stop === 2 && (
        <Note className="-bottom-24 right-0 max-w-64 sm:-bottom-28 lg:-right-4">
          <p className="flex gap-2 text-sm leading-snug">
            <MapPin className="mt-0.5 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
            Asha added a house number, lane and area
          </p>
        </Note>
      )}
      {stop === 3 && (
        <Note className="-bottom-24 right-0 sm:-bottom-28 lg:-right-4">
          <p className="text-sm text-ink-2">Pay online and save {rupees(DISCOUNT * 100)}</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="display text-3xl leading-none tabular-nums">
              {rupees((PRICE - DISCOUNT) * 100)}
            </span>
            <s className="text-sm text-ink-3">{rupees(PRICE * 100)}</s>
          </p>
        </Note>
      )}
      {stop === 4 && (
        <Note className="-bottom-24 right-0 sm:-bottom-28 lg:-right-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="grid size-6 place-items-center rounded-full bg-good-soft text-good-ink">
              <Check className="size-4" aria-hidden="true" />
            </span>
            Nothing to collect at the door
          </p>
        </Note>
      )}
    </div>
  );
}

/** A card that floats beside the parcel. */
function Note({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div
      className={`rise-in absolute z-20 rounded-[1.75rem] border border-line bg-surface p-4 shadow-pop ${className}`}
    >
      {children}
    </div>
  );
}
