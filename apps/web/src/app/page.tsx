import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-6">
      <p className="text-sm font-medium uppercase tracking-wide text-emerald-700">OrderShield</p>
      <h1 className="text-4xl font-semibold">Fewer failed COD orders.</h1>
      <p className="text-lg text-slate-600">
        Risk scoring, address intelligence, customer verification and COD-to-prepaid nudges for D2C
        brands in India. Every order is scored with reasons you can read, and your own rules decide
        what happens next.
      </p>
      <p className="flex gap-4">
        <Link
          href="/login"
          className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
        >
          Merchant sign in
        </Link>
        <Link
          href="/signup"
          className="rounded-md border border-slate-300 px-4 py-2 font-medium hover:bg-white"
        >
          Create an account
        </Link>
      </p>
    </main>
  );
}
