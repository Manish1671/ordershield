import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "../components/logo";
import { buttonClass, PinCode } from "../components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center px-6 py-12">
      <Logo />
      <div className="mt-10">
        <PinCode pin="000404" size="lg" />
      </div>
      <h1 className="display mt-6 text-4xl leading-tight">No page at this address</h1>
      <p className="mt-2 text-ink-2">The link may be old, or part of it may be missing.</p>
      <Link href="/" className={`${buttonClass("primary")} mt-7`}>
        Go to the home page
      </Link>
    </main>
  );
}
