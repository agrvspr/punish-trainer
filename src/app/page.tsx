import Link from "next/link";
import { ContinueAsLastMain } from "@/components/last-main";
import { CURATED_MAINS, listCharacters } from "@/lib/data";

export default async function Home() {
  const characters = await listCharacters();

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12">
      <header className="mb-10">
        <p className="text-sm font-semibold uppercase tracking-widest text-accent">Tekken 8</p>
        <h1 className="mt-2 text-4xl font-bold">Punish Trainer</h1>
        <p className="mt-3 max-w-xl text-muted">
          Short lessons on what to punish and with what. Pick your main, pick an opponent,
          and choose your best punish before the frames are revealed.
        </p>
      </header>

      <ContinueAsLastMain />

      <section>
        <h2 className="mb-1 text-lg font-semibold">Choose your main</h2>
        <p className="mb-4 text-sm text-muted">
          Punishes marked <span className="text-accent">★</span> are hand-picked. The rest are
          picked automatically from frame data.
        </p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {characters.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/play/${c.slug}`}
                className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 transition hover:border-accent hover:bg-surface-2"
              >
                <span className="font-medium">{c.name}</span>
                {CURATED_MAINS.has(c.slug) && (
                  <span className="text-accent" title="Hand-picked punishes">
                    ★
                  </span>
                )}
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
