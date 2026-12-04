import Link from "next/link";
import { getPunishers, listCharacters } from "@/lib/data";

export default async function Home() {
  const [characters, kunimitsu] = await Promise.all([listCharacters(), getPunishers("kunimitsu")]);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12">
      <header className="mb-10">
        <p className="text-sm font-semibold uppercase tracking-widest text-accent">Tekken 8</p>
        <h1 className="mt-2 text-4xl font-bold">Punish Trainer</h1>
        <p className="mt-3 max-w-xl text-muted">
          Short lessons on what to punish and with what. Pick an opponent, see what they
          did, and choose your best punish before the frames are revealed.
        </p>
      </header>

      <section className="mb-10 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Your main: {kunimitsu.character}</h2>
          <span className="text-sm text-muted">More mains coming</span>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(["standing", "crouching"] as const).map((stance) => (
            <div key={stance}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                {stance === "standing" ? "Standing punishes" : "While-standing punishes (after blocking a low)"}
              </h3>
              <ul className="space-y-1 text-sm">
                {kunimitsu[stance].map((p) => (
                  <li key={p.moveId} className="flex gap-3">
                    <span className="w-10 shrink-0 font-mono text-accent">i{p.startup}</span>
                    <span className="font-mono">{p.input}</span>
                    <span className="text-muted">{p.damage} dmg</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold">Choose an opponent</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {characters.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/learn/${c.slug}`}
                className="block rounded-xl border border-border bg-surface px-4 py-3 transition hover:border-accent hover:bg-surface-2"
              >
                <span className="font-medium">{c.name}</span>
                <span className="block text-xs text-muted">{c.moveCount} moves</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-12 text-xs text-muted">
        Frame data from the{" "}
        <a className="underline hover:text-foreground" href="https://wavu.wiki" target="_blank" rel="noreferrer">
          Wavu Wiki
        </a>{" "}
        (CC0). Not affiliated with Bandai Namco. Punishes assume you&apos;re in range: check pushback in practice mode.
      </footer>
    </main>
  );
}
