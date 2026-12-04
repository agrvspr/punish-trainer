import { getCharacter, getPunishers, NotFoundError } from "@/lib/data";
import { grade } from "@/lib/punish";

// POST /api/answer  { opponent, main, moveId, choice }  ->  GradeResult
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const { opponent, main = "kunimitsu", moveId, choice } = body;
  if (typeof opponent !== "string" || typeof main !== "string" || typeof moveId !== "string" || typeof choice !== "string") {
    return Response.json({ error: "opponent, moveId and choice must be strings" }, { status: 400 });
  }
  try {
    const [opponentData, punishers] = await Promise.all([getCharacter(opponent), getPunishers(main)]);
    const move = opponentData.moves.find((m) => m.id === moveId);
    if (!move) return Response.json({ error: `Unknown move: ${moveId}` }, { status: 404 });
    return Response.json(grade(move, choice, punishers));
  } catch (err) {
    if (err instanceof NotFoundError) return Response.json({ error: err.message }, { status: 404 });
    throw err;
  }
}
