"use client";

import type { Persona } from "@/lib/personas";
import { Portrait } from "./Portrait";

/**
 * Choose who to talk to. The selected persona is large; the others are small
 * beside it. It's a native radio group, so arrow keys move between personas and
 * screen readers announce "Lumi, selected, 1 of 2". The order never changes, so
 * the keyboard order stays predictable; only the sizes swap.
 */
export function PersonaPicker({
  personas,
  selectedId,
  onChange,
}: {
  personas: readonly Persona[];
  selectedId: string;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset className="w-full">
      <legend className="sr-only">Who would you like to talk to?</legend>
      <div className="flex items-center justify-center gap-5 sm:gap-8">
        {personas.map((p) => {
          const selected = p.id === selectedId;
          return (
            <label
              key={p.id}
              className={`group flex cursor-pointer flex-col items-center gap-2 rounded-full outline-offset-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                selected ? "" : "opacity-80 transition-opacity hover:opacity-100"
              }`}
            >
              <input
                type="radio"
                name="persona"
                value={p.id}
                checked={selected}
                onChange={() => onChange(p.id)}
                className="sr-only"
              />
              <span className="sr-only">
                {p.name}: {p.role}
                {p.available ? "" : " (coming soon)"}
              </span>
              <Portrait
                persona={p}
                breathe={selected}
                className={`transition-[width,height] duration-300 ease-out ${
                  selected ? "size-48 sm:size-60 lg:size-72" : "size-16 sm:size-20 lg:size-24"
                }`}
              />
              {!selected && (
                <span aria-hidden="true" className="flex flex-col items-center text-base leading-tight">
                  <span className="font-medium text-ink">{p.name}</span>
                  {!p.available && <span className="text-sm text-muted">Coming soon</span>}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
