export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-6">
      <p className="text-sm font-medium uppercase tracking-wide text-emerald-700">OrderShield</p>
      <h1 className="text-4xl font-semibold">Fewer failed COD orders.</h1>
      <p className="text-lg text-slate-600">
        Risk scoring, address intelligence and customer verification for D2C brands. The merchant
        dashboard is coming in a later phase.
      </p>
      <p>
        <a href="/login" className="font-medium text-emerald-700 underline">
          Merchant sign in
        </a>
      </p>
    </main>
  );
}
