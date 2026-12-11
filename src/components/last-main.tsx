"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "punish-trainer:main";

/** Remembers the main you picked so the home page can offer to continue with them. */
export function RememberMain({ slug, name }: { slug: string; name: string }) {
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ slug, name }));
  }, [slug, name]);
  return null;
}

export function ContinueAsLastMain() {
  const [last, setLast] = useState<{ slug: string; name: string } | null>(null);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      // Reading localStorage has to wait until after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setLast(JSON.parse(saved));
    } catch {
      // ignore bad saved data
    }
  }, []);
  if (!last) return null;
  return (
    <Link
      href={`/play/${last.slug}`}
      className="mb-8 inline-block rounded-xl bg-accent px-5 py-3 font-bold text-black transition hover:brightness-110"
    >
      Continue as {last.name} →
    </Link>
  );
}
