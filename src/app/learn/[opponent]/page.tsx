import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCharacter, listCharacters, NotFoundError } from "@/lib/data";
import type { CharacterData } from "@/lib/types";
import LessonPlayer from "./lesson-player";

// Frame data is static, so build one page per opponent ahead of time.
export async function generateStaticParams() {
  return (await listCharacters()).map((c) => ({ opponent: c.slug }));
}

export default function LearnPage({ params }: PageProps<"/learn/[opponent]">) {
  return (
    <Suspense fallback={<p className="mt-20 text-center text-muted">Building your lesson…</p>}>
      <Lesson params={params} />
    </Suspense>
  );
}

async function Lesson({ params }: { params: PageProps<"/learn/[opponent]">["params"] }) {
  const { opponent } = await params;
  let data: CharacterData;
  try {
    data = await getCharacter(opponent);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
  return <LessonPlayer opponentSlug={data.slug} opponentName={data.character} mainSlug="kunimitsu" />;
}
