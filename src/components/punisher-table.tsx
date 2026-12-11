import type { PunisherSet } from "@/lib/types";

export default function PunisherTable({ set }: { set: PunisherSet }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{set.character}&apos;s punishes</h2>
        <span className="text-xs text-muted">
          {set.source === "curated"
            ? "Hand-picked list"
            : "Picked automatically from frame data. Double-check in practice mode."}
        </span>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(["standing", "crouching"] as const).map((stance) => (
          <div key={stance}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
              {stance === "standing" ? "Standing" : "While standing (after blocking a low)"}
            </h3>
            <ul className="space-y-1 text-sm">
              {set[stance].map((p) => (
                <li key={p.moveId} className="flex gap-3">
                  <span className="w-10 shrink-0 font-mono text-accent">i{p.startup}</span>
                  <span className="font-mono">{p.input}</span>
                  <span className="text-muted">
                    {p.launcher ? "launcher" : `${p.damage} dmg`}
                    {p.listedStartup !== p.startup && ` · listed i${p.listedStartup}, motion input`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
