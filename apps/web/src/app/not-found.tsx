import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "../components/logo";
import { Scene, Street } from "../components/street";
import { buttonClass, PinCode } from "../components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Scene
      className="[--ground:5rem]"
      scene={
        <Street
          block="homes"
          className="absolute bottom-(--foot) right-0 h-[19rem] max-w-none max-sm:-right-16 lg:h-[min(34rem,38vw)]"
        />
      }
    >
      <main className="column flex min-h-dvh flex-col items-start pb-96 pt-8 lg:pb-40">
        <Logo />
        <div className="mt-20 bg-white text-[#141c46]">
          <PinCode pin="000404" size="lg" />
        </div>
        <h1 className="display mt-6 max-w-[9ch] text-6xl leading-[0.94] lg:text-7xl">
          No page at this address
        </h1>
        <p className="mt-4 max-w-[34ch] text-lg text-ink-2">
          The link may be old, or part of it may be missing.
        </p>
        <Link href="/" className={`${buttonClass("primary", "lg")} mt-7`}>
          Go to the home page
        </Link>
      </main>
    </Scene>
  );
}
