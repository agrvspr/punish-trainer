import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RememberMain } from "@/components/last-main";
import PunisherTable from "@/components/punisher-table";
import { getPunishers, listCharacters, NotFoundError } from "@/lib/data";
import type { PunisherSet } from "@/lib/types";

// One page per main, built ahead of time.
export async function generateStaticParams() {
  return (await listCharacters()).map((c) => ({ main: c.slug }));
}

export default function MainPage({ params }: PageProps<"/play/[main]">) {
  return (
    <Suspense fallback={<p className="mt-20 text-center text-muted">Loading…</p>}>
      <MainContent params={params} />
    </Suspense>
  );
}

async function MainContent({ params }: { params: PageProps<"/play/[main]">["params"] }) {
  const { main } = await params;
  let punishers: PunisherSet;
  try {
    punishers = await getPunishers(main);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
  const opponents = await listCharacters();

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12">
      <RememberMain slug={punishers.slug} name={punishers.character} />
      <Link href="/" className="text-sm text-muted hover:text-foreground">
        ← Change main
      </Link>
      <h1 className="mt-3 mb-8 text-4xl font-bold">Playing as {punishers.character}</h1>

      <PunisherTable set={punishers} />

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Choose an opponent</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {opponents.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/play/${punishers.slug}/vs/${c.slug}`}
                className="block rounded-xl border border-border bg-surface px-4 py-3 transition hover:border-accent hover:bg-surface-2"
              >
                <span className="font-medium">{c.name}</span>
                <span className="block text-xs text-muted">{c.moveCount} moves</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
