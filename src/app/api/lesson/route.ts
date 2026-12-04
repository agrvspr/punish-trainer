import type { NextRequest } from "next/server";
import { getCharacter, getPunishers, NotFoundError } from "@/lib/data";
import { buildLesson } from "@/lib/lesson";

// GET /api/lesson?opponent=kazuya&main=kunimitsu
// Returns questions without block frames; answers are checked by POST /api/answer.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const opponent = params.get("opponent");
  const main = params.get("main") ?? "kunimitsu";
  if (!opponent) {
    return Response.json({ error: "opponent is required" }, { status: 400 });
  }
  try {
    const [opponentData, punishers] = await Promise.all([getCharacter(opponent), getPunishers(main)]);
    return Response.json(buildLesson(opponentData, punishers));
  } catch (err) {
    if (err instanceof NotFoundError) return Response.json({ error: err.message }, { status: 404 });
    throw err;
  }
}
