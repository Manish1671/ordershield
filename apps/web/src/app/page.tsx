import { DEFAULT_RULES } from "@ordershield/shared";
import { ArrowDown, ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { SampleChart } from "../components/landing/sample-chart";
import { ScoreDemo } from "../components/landing/score-demo";
import { Logo } from "../components/logo";
import { ThemeToggle } from "../components/theme-toggle";
import { Badge, buttonClass, PinCode } from "../components/ui";
import { describeAction, describeCondition } from "../lib/rule-text";
import { webhookExample } from "../lib/webhook-example";

const wrap = "mx-auto w-full max-w-[1200px] px-5 sm:px-8";
const onInk =
  "inline-flex h-12 items-center gap-2 rounded-xl px-5 font-medium transition-colors active:translate-y-px";

const ROUTE = [
  {
    title: "Order placed",
    text: "Your store sends it over by webhook, whatever platform it runs on.",
  },
  {
    title: "Scored",
    text: "PIN code history, address, phone, value and past orders add up to one number.",
  },
  {
    title: "Customer asked",
    text: "Only the doubtful ones get a message: confirm, fix the address, or cancel.",
  },
  {
    title: "Paid or confirmed",
    text: "Offer a small discount to pay online, and there is nothing left to refuse at the door.",
  },
  {
    title: "Shipped, and learned from",
    text: "Every delivery or return improves the next score for that customer and PIN code.",
  },
];

export default function HomePage() {
  return (
    <>
      <div className="bg-[#1d2f8c] text-white selection:bg-white selection:text-[#1d2f8c]">
        <header className={`${wrap} flex h-20 items-center gap-2`}>
          <Logo inverse />
          <span className="ml-auto" />
          <ThemeToggle className="text-white/85 hover:bg-white/10" />
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/10"
          >
            Sign in
          </Link>
        </header>
        <div
          className={`${wrap} grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-12 pb-20 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:pb-28 lg:pt-10`}
        >
          <div>
            <h1 className="display text-[clamp(2.9rem,6.4vw,5.1rem)] leading-[0.95] [font-stretch:92%]">
              Stop shipping orders that come straight back.
            </h1>
            <p className="mt-6 max-w-[50ch] text-lg leading-relaxed text-white/85">
              With cash on delivery, a customer can refuse at the door and you pay shipping both
              ways. OrderShield scores each order, checks the doubtful ones with the customer, and
              lets the rest ship.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/signup" className={`${onInk} bg-white text-[#1d2f8c] hover:bg-white/90`}>
                Create an account
              </Link>
              <a href="#route" className={`${onInk} border border-white/40 hover:bg-white/10`}>
                Follow an order
                <ArrowDown className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>
          <div>
            <p className="mb-3 text-sm text-white/85">Change this order and watch its score:</p>
            <ScoreDemo />
            <p className="mt-3 text-[13px] leading-snug text-white/75">
              These are the points the product uses. It also checks the phone, name, PIN code
              history and time of day.
            </p>
          </div>
        </div>
      </div>

      <main>
        <section id="route" className={`${wrap} scroll-mt-8 py-20 lg:py-28`}>
          <h2 className="display max-w-[18ch] text-4xl leading-[1.02] sm:text-5xl">
            One order, from checkout to the door
          </h2>
          <ol className="mt-12 grid gap-0 lg:grid-cols-5">
            {ROUTE.map((stop, i) => (
              <li key={stop.title} className="relative flex gap-5 pb-9 last:pb-0 lg:block lg:pb-0">
                {i < ROUTE.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 bg-brand lg:left-8 lg:top-[15px] lg:h-0.5 lg:w-[calc(100%-2rem)]"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="label-type relative grid size-8 shrink-0 place-items-center rounded-full bg-brand text-lg leading-none text-white"
                >
                  {i + 1}
                </span>
                <div className="lg:mt-5 lg:pr-6">
                  <h3 className="font-semibold">{stop.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink-2">{stop.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-line bg-surface">
          <div
            className={`${wrap} grid grid-cols-[minmax(0,1fr)] items-center gap-x-16 gap-y-12 py-20 lg:grid-cols-2 lg:py-28`}
          >
            <div>
              <h2 className="display text-4xl leading-[1.02] sm:text-5xl">
                “Near hanuman mandir” is not an address
              </h2>
              <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-ink-2">
                Couriers give up on addresses like that. OrderShield spots them, Hinglish directions
                included, and asks the customer for exactly what is missing before you print the
                label.
              </p>
            </div>
            <AddressFix />
          </div>
        </section>

        <section className={`${wrap} py-20 lg:py-28`}>
          <h2 className="display text-4xl leading-[1.02] sm:text-5xl">Rules you can read aloud</h2>
          <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-ink-2">
            You decide what happens to a risky order. Every brand starts with these four rules.
            Change them with a form, and try them on a past order before you rely on them.
          </p>
          <ol className="mt-10 border-t border-line">
            {DEFAULT_RULES.map((rule) => (
              <li
                key={rule.name}
                className="grid gap-x-10 gap-y-3 border-b border-line py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
              >
                <p className="leading-relaxed">
                  <span className="text-ink-3">When</span> {describeCondition(rule.conditions)}
                </p>
                <p className="flex flex-wrap items-start gap-1.5">
                  {rule.actions.map((a) => (
                    <Badge
                      key={a.type}
                      tone={a.type === "HOLD" || a.type === "FLAG" ? "amber" : "blue"}
                    >
                      {describeAction(a)}
                    </Badge>
                  ))}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-line bg-surface">
          <div className={`${wrap} py-20 lg:py-28`}>
            <h2 className="display max-w-[20ch] text-4xl leading-[1.02] sm:text-5xl">
              See what is risky, and where it comes from
            </h2>
            <p className="mb-10 mt-5 max-w-[60ch] text-lg leading-relaxed text-ink-2">
              Return rates by PIN region, customer replies, prepaid conversions, and an estimate of
              shipping saved that uses your own cost per return, never a guess.
            </p>
            <SampleChart />
          </div>
        </section>

        <section
          className={`${wrap} grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-10 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:py-28`}
        >
          <div>
            <h2 className="display text-4xl leading-[1.02] sm:text-5xl">
              One signed request connects your store
            </h2>
            <ul className="mt-7 flex flex-col gap-4 text-ink-2">
              <Point title="Signed and timestamped">
                Every order carries an HMAC signature. Old or altered requests are refused.
              </Point>
              <Point title="Safe to send twice">
                The same order id is stored once, so retries never create duplicates.
              </Point>
              <Point title="Kept apart by brand">
                Every query is limited to your brand in one central place.
              </Point>
            </ul>
          </div>
          <pre
            tabIndex={0}
            aria-label="Example request in Node.js"
            className="max-h-[34rem] overflow-auto rounded-2xl [color-scheme:dark] bg-[#0f1630] p-6 font-mono text-[13px] leading-relaxed text-[#dfe6fb]"
          >
            {webhookExample("https://api.your-domain.com")}
          </pre>
        </section>

        <section className="bg-[#1d2f8c] text-white">
          <div className={`${wrap} flex flex-wrap items-end justify-between gap-8 py-16 lg:py-20`}>
            <h2 className="display max-w-[16ch] text-4xl leading-[1.02] sm:text-6xl">
              Check the next order before it ships
            </h2>
            <Link href="/signup" className={`${onInk} bg-white text-[#1d2f8c] hover:bg-white/90`}>
              Create an account
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer
        className={`${wrap} flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-8 text-sm text-ink-3`}
      >
        <Logo />
        <p>Demo data is synthetic, and payments run in test mode.</p>
        <Link href="/login" className={buttonClass("ghost", "sm")}>
          Merchant sign in
        </Link>
      </footer>
    </>
  );
}

function Point({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <Check className="mt-1 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
      <span>
        <span className="block font-semibold text-ink">{title}</span>
        {children}
      </span>
    </li>
  );
}

/** The same address before and after the customer fixes it. Scores come from the risk service. */
function AddressFix() {
  return (
    <div className="flex flex-col">
      <div className="rounded-2xl border border-line bg-bg p-6">
        <div className="flex items-start justify-between gap-4">
          <p className="label-type text-2xl leading-snug">
            Near hanuman mandir
            <br />
            Patna, Bihar
          </p>
          <Badge tone="amber">Address 40/100</Badge>
        </div>
        <ul className="mt-4 flex flex-col gap-1 text-[15px] text-ink-2">
          <li>Add your house, flat or plot number.</li>
          <li>Keep the landmark, but also give the house number and street.</li>
        </ul>
      </div>
      <span className="z-10 -my-3 ml-6 grid size-10 place-items-center rounded-full bg-brand text-white">
        <ArrowDown className="size-5" aria-hidden="true" />
      </span>
      <div className="rounded-2xl border border-line bg-bg p-6">
        <div className="flex items-start justify-between gap-4">
          <p className="label-type text-2xl leading-snug">
            House 14, Lane 3, Kankarbagh Colony
            <br />
            Near Hanuman Mandir
            <br />
            Patna, Bihar
          </p>
          <Badge tone="green">Address 95/100</Badge>
        </div>
        <div className="mt-4">
          <PinCode pin="800020" size="lg" />
        </div>
      </div>
    </div>
  );
}
