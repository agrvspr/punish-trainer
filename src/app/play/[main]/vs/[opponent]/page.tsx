import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCharacter, NotFoundError } from "@/lib/data";
import type { CharacterData } from "@/lib/types";
import LessonPlayer from "./lesson-player";

export default function LessonPage({ params }: PageProps<"/play/[main]/vs/[opponent]">) {
  return (
    <Suspense fallback={<p className="mt-20 text-center text-muted">Building your lesson…</p>}>
      <Lesson params={params} />
    </Suspense>
  );
}

async function Lesson({ params }: { params: PageProps<"/play/[main]/vs/[opponent]">["params"] }) {
  const { main, opponent } = await params;
  let mainData: CharacterData;
  let opponentData: CharacterData;
  try {
    [mainData, opponentData] = await Promise.all([getCharacter(main), getCharacter(opponent)]);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
  return (
    <LessonPlayer
      mainSlug={mainData.slug}
      mainName={mainData.character}
      opponentSlug={opponentData.slug}
      opponentName={opponentData.character}
    />
  );
}
