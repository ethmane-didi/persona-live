/** A segmented level bar (0..1). Visual only: pair it with a text status. */
export function LevelMeter({ level, segments = 16 }: { level: number; segments?: number }) {
  const lit = Math.round(Math.min(1, Math.max(0, level)) * segments);
  return (
    <div aria-hidden="true" className="flex h-3 w-full items-center gap-1">
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className={`h-full flex-1 rounded-full transition-colors duration-100 ${i < lit ? "bg-accent" : "bg-line"}`}
        />
      ))}
    </div>
  );
}
