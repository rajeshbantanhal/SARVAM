export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <h1 className="text-3xl font-bold tracking-widest text-cyan-400">
            SARVAM
          </h1>
          <span className="rounded-full border border-slate-700 px-4 py-2 text-sm">
            Coming Soon
          </span>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-24 text-center">
        <p className="mb-5 text-sm font-semibold uppercase tracking-widest text-cyan-400">
          AI-powered Everyday Life Ecosystem
        </p>

        <h2 className="text-5xl font-bold leading-tight md:text-7xl">
          Everything You Need,
          <span className="block text-cyan-400">Connected.</span>
        </h2>

        <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300">
          Your tasks, reminders, documents and daily life,
          connected in one intelligent platform.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {["Tell", "Understand", "Plan", "Complete"].map((step, i) => (
            <div
              key={step}
              className="rounded-2xl border border-slate-700 bg-slate-900 p-6"
            >
              <p className="text-sm text-cyan-400">0{i + 1}</p>
              <h3 className="mt-2 text-xl font-semibold">{step}</h3>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-800 py-6 text-center text-sm text-slate-400">
        © SARVAM — Everything You Need, Connected.
      </footer>
    </main>
  );
}