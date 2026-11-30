import type { Persona } from "@/lib/personas";

/**
 * The persona's round portrait. Until we have a licensed likeness it's an
 * original gradient (Lumi: sunrise, Kai: dusk) that slowly breathes (static with
 * reduced motion). Decorative: the persona's name is always shown next to it.
 */
export function Portrait({
  persona,
  className = "",
  breathe = true,
}: {
  persona: Persona;
  className?: string;
  breathe?: boolean;
}) {
  return (
    <div className={`portrait-halo shrink-0 ${className}`} aria-hidden="true">
      {persona.portraitUrl ? (
        <img src={persona.portraitUrl} alt="" className="h-full w-full rounded-full object-cover" />
      ) : (
        <div
          className={`h-full w-full rounded-full ${persona.gradient === "dusk" ? "portrait-dusk" : "portrait-sun"} ${
            breathe ? "motion-safe:animate-breathe" : ""
          }`}
        />
      )}
    </div>
  );
}
