import type { ReactNode } from "react";

/** A slim warm banner across the top, e.g. the sign-up prompt for signed-out visitors. */
export function Banner({ children, action, label }: { children: ReactNode; action: ReactNode; label: string }) {
  return (
    <aside
      aria-label={label}
      className="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-line bg-glow/20 px-4 py-3 text-center text-base"
    >
      <p className="text-ink">{children}</p>
      {action}
    </aside>
  );
}
