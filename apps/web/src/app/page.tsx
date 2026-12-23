import { DEFAULT_RULES } from "@ordershield/shared";
import { ArrowDown, ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DemoButton } from "../components/demo-button";
import { Journey } from "../components/landing/journey";
import { SampleChart } from "../components/landing/sample-chart";
import { ScoreDemo } from "../components/landing/score-demo";
import { Logo } from "../components/logo";
import { ThemeToggle } from "../components/theme-toggle";
import { Scene, Street } from "../components/street";
import { Badge, buttonClass } from "../components/ui";
import { HAS_DEMO } from "../lib/demo";
import { describeAction, describeCondition } from "../lib/rule-text";
import { webhookExample } from "../lib/webhook-example";

const wrap = "column";
const heading = "display text-4xl leading-none sm:text-5xl lg:text-6xl";

export default function HomePage() {
  return (
    <>
      <Scene
        kite
        className="[--ground:7rem]"
        scene={
          <Street
            block="home"
            courier
            className="absolute bottom-(--foot) right-0 h-[19rem] max-w-none max-sm:-right-16 lg:h-[min(36rem,39vw)]"
          />
        }
      >
        <header className={`${wrap} flex h-18 items-center`}>
          <Logo />
          <span className="ml-auto flex items-center gap-1 rounded-full bg-surface p-1 shadow-card">
            <ThemeToggle />
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-medium hover:bg-track"
            >
              Sign in
            </Link>
          </span>
        </header>
        <div
          className={`${wrap} flex min-h-[50rem] flex-col pb-[27rem] pt-14 lg:min-h-[44rem] lg:justify-center lg:pb-64 lg:pt-4`}
        >
          <h1 className="display max-w-[12ch] text-wrap! text-[clamp(3.1rem,5.5vw,5.4rem)] leading-[0.92]">
            Stop shipping orders that come straight back.
          </h1>
          <p className="mt-6 max-w-[36ch] text-lg leading-relaxed text-ink-2">
            Customers can refuse cash on delivery at the door, and you pay shipping both ways.
            OrderShield checks the doubtful orders first.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            {HAS_DEMO ? (
              <DemoButton />
            ) : (
              <Link href="/signup" className={buttonClass("primary", "lg")}>
                Create an account
              </Link>
            )}
            <a
              href="#route"
              className="inline-flex items-center gap-1.5 font-medium underline decoration-ink/30 underline-offset-8 hover:decoration-ink"
            >
              Follow an order
              <ArrowDown className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </Scene>

      <main>
        <section
          className={`${wrap} relative z-10 -mt-16 rounded-[2rem] bg-surface p-6 shadow-pop sm:p-10`}
        >
          <h2 className="display text-3xl leading-tight sm:text-4xl">
            Change this order and watch its score
          </h2>
          <p className="mb-8 mt-2 text-ink-3">
            These are the points the product uses. It also checks the phone, name, PIN code history
            and time of day.
          </p>
          <ScoreDemo />
        </section>

        <section id="route" className={`${wrap} scroll-mt-4 pt-20 lg:pt-28`}>
          <h2 className="display max-w-[18ch] pb-8 text-4xl leading-[1.02] sm:text-6xl lg:pb-0">
            One parcel, from checkout to the door
          </h2>
          <Journey />
        </section>

        <section className="bg-marigold-block py-20 lg:py-28">
          <div className={wrap}>
            <h2 className={heading}>Rules you can read aloud</h2>
            <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-ink-2">
              You decide what happens to a risky order. Every brand starts with these four rules.
              Change them with a form, and try them on a past order before you rely on them.
            </p>
            <ol className="mt-12 grid gap-4 lg:grid-cols-2">
              {DEFAULT_RULES.map((rule) => (
                <li
                  key={rule.name}
                  className="flex flex-col justify-between gap-6 rounded-[1.75rem] bg-surface p-7"
                >
                  <p className="display text-2xl leading-snug">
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
          </div>
        </section>

        <section className="bg-sky-block">
          <div className={`${wrap} py-20 lg:py-28`}>
            <h2 className="display max-w-[16ch] text-4xl leading-none sm:text-5xl lg:text-6xl">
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
            <h2 className={heading}>One signed request connects your store</h2>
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

        <Scene
          className="[--ground:3.5rem]"
          scene={
            <Street
              block="market"
              className="absolute bottom-(--foot) right-0 h-[17rem] max-w-none max-sm:-right-16 lg:h-[min(30rem,36vw)]"
            />
          }
        >
          <div
            className={`${wrap} flex min-h-[38rem] flex-col items-start pb-80 pt-20 lg:min-h-[36rem] lg:justify-center lg:py-20`}
          >
            <h2 className="display max-w-[11ch] text-5xl leading-[0.95] lg:text-7xl">
              Check the next order before it ships
            </h2>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {HAS_DEMO && <DemoButton />}
              <Link
                href="/signup"
                className={buttonClass(HAS_DEMO ? "secondary" : "primary", "lg")}
              >
                Create an account
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Scene>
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
