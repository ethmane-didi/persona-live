import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Round 48px call control, drawn over video (so light-on-dark in both themes).
 *   glass:    normal
 *   alert:    something is off (mic muted, camera off), solid white like most call apps
 *   selected: a feature is on (captions, demo video)
 *   danger:   leave
 */
type Tone = "glass" | "alert" | "selected" | "danger";

const TONES: Record<Tone, string> = {
  glass: "bg-white/15 text-white ring-1 ring-white/25 hover:bg-white/25",
  alert: "bg-white text-[#2b2420] hover:bg-white/90",
  selected: "bg-white/30 text-white ring-2 ring-white hover:bg-white/40",
  danger: "bg-[#b3261e] text-white hover:bg-[#9a1f18]",
};

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> & {
  /** Read by screen readers and shown as a tooltip. Keep it stable; use `pressed` for on/off. */
  label: string;
  pressed?: boolean;
  tone?: Tone;
  children: ReactNode;
};

export function IconButton({ label, pressed, tone = "glass", className = "", children, ...props }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`inline-flex size-12 shrink-0 items-center justify-center rounded-full backdrop-blur-md transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-60 ${TONES[tone]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
