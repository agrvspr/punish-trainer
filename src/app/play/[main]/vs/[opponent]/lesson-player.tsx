"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { NOT_PUNISHABLE, type GradeResult, type Lesson, type Question } from "@/lib/types";

const MAX_HEARTS = 3;
const XP_FIRST_TRY = 10;
const XP_RETRY = 5;

type Status = "loading" | "playing" | "done" | "out" | "error";

interface Props {
  opponentSlug: string;
  opponentName: string;
  mainSlug: string;
  mainName: string;
}

export default function LessonPlayer({ opponentSlug, opponentName, mainSlug, mainName }: Props) {
  const backHref = `/play/${mainSlug}`;
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [queue, setQueue] = useState<Question[]>([]);
  const [cleared, setCleared] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [xp, setXp] = useState(0);
  const [missed, setMissed] = useState<GradeResult[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [lessonKey, setLessonKey] = useState(0);

  const current = queue[0];
  const missedIds = useMemo(() => new Set(missed.map((m) => m.moveId)), [missed]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/lesson?opponent=${encodeURIComponent(opponentSlug)}&main=${encodeURIComponent(mainSlug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json()).error ?? `HTTP ${res.status}`);
        return res.json() as Promise<Lesson>;
      })
      .then((lesson) => {
        if (cancelled) return;
        setQueue(lesson.questions);
        setTotal(lesson.questions.length);
        setCleared(0);
        setHearts(MAX_HEARTS);
        setXp(0);
        setMissed([]);
        setSelected(null);
        setResult(null);
        setStatus(lesson.questions.length ? "playing" : "error");
        if (!lesson.questions.length) setError(`No quizzable moves found for ${opponentName}.`);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setError(err.message);
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [opponentSlug, opponentName, mainSlug, lessonKey]);

  const check = useCallback(async () => {
    if (!current || !selected || checking || result) return;
    setChecking(true);
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opponent: opponentSlug, main: mainSlug, moveId: current.moveId, choice: selected }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? `HTTP ${res.status}`);
      setResult(await res.json());
    } catch (err) {
      setError((err as Error).message);
      setStatus("error");
    } finally {
      setChecking(false);
    }
  }, [current, selected, checking, result, opponentSlug, mainSlug]);

  const next = useCallback(() => {
    if (!result || !current) return;
    if (result.correct) {
      setXp((x) => x + (missedIds.has(current.moveId) ? XP_RETRY : XP_FIRST_TRY));
      setCleared((c) => c + 1);
      const rest = queue.slice(1);
      setQueue(rest);
      if (!rest.length) setStatus("done");
    } else {
      if (!missedIds.has(current.moveId)) setMissed((m) => [...m, result]);
      const left = hearts - 1;
      setHearts(left);
      if (left <= 0) setStatus("out");
      else setQueue([...queue.slice(1), current]); // wrong answers come back at the end
    }
    setSelected(null);
    setResult(null);
  }, [result, current, queue, hearts, missedIds]);

  // Keyboard: 1-9 pick an option, Enter checks / continues.
  useEffect(() => {
    if (status !== "playing" || !current) return;
    const choices = [...current.options.map((o) => o.moveId), NOT_PUNISHABLE];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (result) next();
        else check();
        return;
      }
      const n = Number(e.key);
      if (!result && n >= 1 && n <= choices.length) setSelected(choices[n - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, current, result, next, check]);

  const restart = () => {
    setStatus("loading");
    setLessonKey((k) => k + 1);
  };

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-6">
      <TopBar progress={total ? cleared / total : 0} hearts={hearts} backHref={backHref} />
      <p className="mt-3 text-center text-xs uppercase tracking-widest text-muted">
        {mainName} vs {opponentName}
      </p>

      {status === "loading" && <p className="mt-20 text-center text-muted">Building your lesson…</p>}

      {status === "error" && (
        <div className="mt-20 text-center">
          <p className="text-bad">Something went wrong: {error}</p>
          <button onClick={restart} className="mt-4 rounded-xl bg-surface-2 px-5 py-2">
            Try again
          </button>
        </div>
      )}

      {status === "playing" && current && (
        <QuestionView
          question={current}
          opponentName={opponentName}
          selected={selected}
          result={result}
          retry={missedIds.has(current.moveId)}
          onSelect={(id) => !result && setSelected(id)}
        />
      )}

      {(status === "done" || status === "out") && (
        <Summary
          won={status === "done"}
          xp={xp}
          cleared={cleared}
          total={total}
          missed={missed}
          opponentName={opponentName}
          onRestart={restart}
          backHref={backHref}
        />
      )}

      {status === "playing" && current && (
        <FeedbackBar
          result={result}
          opponentSlug={opponentSlug}
          opponentName={opponentName}
          canCheck={!!selected && !checking}
          onCheck={check}
          onNext={next}
        />
      )}
    </main>
  );
}

function TopBar({ progress, hearts, backHref }: { progress: number; hearts: number; backHref: string }) {
  return (
    <div className="flex items-center gap-4">
      <Link href={backHref} aria-label="Quit lesson" className="text-2xl leading-none text-muted hover:text-foreground">
        ×
      </Link>
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-good transition-all duration-500" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="flex gap-1 text-lg" aria-label={`${hearts} hearts left`}>
        {Array.from({ length: MAX_HEARTS }, (_, i) => (
          <span key={i} className={i < hearts ? "text-bad" : "text-surface-2"}>
            ♥
          </span>
        ))}
      </div>
    </div>
  );
}

const LEVEL_NAMES: Record<string, string> = { h: "High", m: "Mid", l: "Low", s: "Special" };

function HitLevels({ levels }: { levels: string }) {
  const parts = levels.split(",").filter(Boolean);
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {parts.map((p, i) => {
        const key = p.replace(/[^a-z]/gi, "").toLowerCase();
        const name = key.startsWith("s") ? `Special ${LEVEL_NAMES[key[1]] ?? ""}`.trim() : LEVEL_NAMES[key[0]] ?? p;
        const tone = key.includes("l") ? "border-sky-500/50 text-sky-300" : key.includes("h") ? "border-fuchsia-500/50 text-fuchsia-300" : "border-amber-500/50 text-amber-300";
        return (
          <span key={i} className={`rounded-md border px-2 py-0.5 text-xs font-medium ${tone}`}>
            {name}
          </span>
        );
      })}
    </div>
  );
}

function QuestionView({
  question, opponentName, selected, result, retry, onSelect,
}: {
  question: Question;
  opponentName: string;
  selected: string | null;
  result: GradeResult | null;
  retry: boolean;
  onSelect: (id: string) => void;
}) {
  const choices = [
    ...question.options.map((o) => ({
      id: o.moveId,
      input: o.input,
      detail: [
        `${o.damage} dmg`,
        o.label,
        o.listedStartup !== o.startup && `listed i${o.listedStartup}, +${o.startup - o.listedStartup} for the motion`,
      ].filter(Boolean).join(" · "),
      frames: `i${o.startup}`,
    })),
    { id: NOT_PUNISHABLE, input: "Not punishable", detail: "It's safe on block", frames: "" },
  ];
  const bestIds = new Set(result?.best.map((b) => b.moveId) ?? []);
  if (result && !result.best.length) bestIds.add(NOT_PUNISHABLE);

  return (
    <div className="mt-8 flex flex-1 flex-col pb-40">
      {retry && <p className="mb-2 text-sm font-semibold text-accent">Previous mistake</p>}
      <h2 className="text-xl font-bold">You blocked this. What&apos;s your best punish?</h2>

      <div data-move-id={question.moveId} className="mt-6 rounded-2xl border border-border bg-surface p-6 text-center">
        <p className="text-sm text-muted">{opponentName}</p>
        <p className="mt-1 font-mono text-4xl font-bold tracking-tight">{question.input}</p>
        {question.name && <p className="mt-1 text-muted">{question.name}</p>}
        <div className="mt-4">
          <HitLevels levels={question.hitLevels} />
        </div>
        {question.stance === "crouching" && (
          <p className="mt-4 text-sm text-sky-300">You&apos;re crouching after blocking this. Think while-standing.</p>
        )}
      </div>

      <ul className="mt-6 grid gap-2.5">
        {choices.map((c, i) => {
          const isSelected = selected === c.id;
          let style = "border-border bg-surface hover:bg-surface-2";
          if (result && bestIds.has(c.id)) style = "border-good bg-good/10";
          else if (result && isSelected) style = "border-bad bg-bad/10";
          else if (isSelected) style = "border-accent bg-accent/10";
          return (
            <li key={c.id}>
              <button
                onClick={() => onSelect(c.id)}
                disabled={!!result}
                className={`flex w-full items-center gap-4 rounded-xl border-2 px-4 py-3 text-left transition ${style}`}
              >
                <kbd className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-xs text-muted">
                  {i + 1}
                </kbd>
                <span className="flex-1">
                  <span className="font-mono font-semibold">{c.input}</span>
                  <span className="block text-xs text-muted">{c.detail}</span>
                </span>
                {c.frames && <span className="font-mono text-sm text-accent">{c.frames}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FeedbackBar({
  result, opponentSlug, opponentName, canCheck, onCheck, onNext,
}: {
  result: GradeResult | null;
  opponentSlug: string;
  opponentName: string;
  canCheck: boolean;
  onCheck: () => void;
  onNext: () => void;
}) {
  const tone = !result ? "border-border bg-background" : result.correct ? "border-good/40 bg-[#123222]" : "border-bad/40 bg-[#3a1618]";
  return (
    <div className={`fixed inset-x-0 bottom-0 border-t-2 ${tone}`}>
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center">
        <div className="flex-1" aria-live="polite">
          {result && (
            <>
              <p className={`text-lg font-bold ${result.correct ? "text-good" : "text-bad"}`}>
                {!result.correct ? "Not quite" : result.best.length ? "Nice punish!" : "Correct, it's safe!"}
                <span className="ml-2 font-mono text-sm font-normal text-muted">
                  {result.input}: {result.blockRaw} on block
                </span>
              </p>
              <p className="mt-1 text-sm">{result.explanation}</p>
              {/* Only shown after answering: the clips on Okizeme display the block frames. */}
              <div className="mt-1 flex gap-4 text-xs text-muted">
                <a href={result.wikiUrl} target="_blank" rel="noreferrer" className="underline hover:text-foreground">
                  Frame data ↗
                </a>
                <a
                  href={`https://okizeme.gg/database/${opponentSlug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline hover:text-foreground"
                >
                  Watch {opponentName}&apos;s moves on Okizeme ↗
                </a>
              </div>
            </>
          )}
        </div>
        <button
          onClick={result ? onNext : onCheck}
          disabled={!result && !canCheck}
          className={`rounded-xl px-8 py-3 font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            !result ? "bg-accent text-black" : result.correct ? "bg-good text-black" : "bg-bad text-white"
          }`}
        >
          {result ? "Continue" : "Check"}
        </button>
      </div>
    </div>
  );
}

function Summary({
  won, xp, cleared, total, missed, opponentName, onRestart, backHref,
}: {
  backHref: string;
  won: boolean;
  xp: number;
  cleared: number;
  total: number;
  missed: GradeResult[];
  opponentName: string;
  onRestart: () => void;
}) {
  return (
    <div className="mt-12 text-center">
      <h2 className="text-3xl font-bold">{won ? "Lesson complete!" : "Out of hearts"}</h2>
      <p className="mt-2 text-muted">
        {won ? `You cleared all ${total} ${opponentName} moves.` : `You cleared ${cleared} of ${total}. Review the misses and try again.`}
      </p>
      <div className="mx-auto mt-8 grid max-w-sm grid-cols-2 gap-3">
        <Stat label="XP earned" value={String(xp)} />
        <Stat label="First-try accuracy" value={`${Math.round(((total - missed.length) / Math.max(total, 1)) * 100)}%`} />
      </div>

      {missed.length > 0 && (
        <div className="mx-auto mt-8 max-w-lg text-left">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">Review</h3>
          <ul className="space-y-2">
            {missed.map((m) => (
              <li key={m.moveId} className="rounded-xl border border-border bg-surface px-4 py-3">
                <p>
                  <span className="font-mono font-semibold">{m.input}</span>
                  <span className="ml-2 font-mono text-sm text-muted">{m.blockRaw}</span>
                </p>
                <p className="text-sm text-muted">
                  {m.best.length ? `Punish with ${m.best.map((b) => b.input).join(" or ")}` : "Not punishable"}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-10 flex justify-center gap-3">
        <button onClick={onRestart} className="rounded-xl bg-accent px-6 py-3 font-bold text-black">
          New lesson
        </button>
        <Link href={backHref} className="rounded-xl bg-surface-2 px-6 py-3 font-bold">
          Change opponent
        </Link>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
