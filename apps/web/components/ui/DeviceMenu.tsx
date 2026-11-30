"use client";

import { useId } from "react";
import { useMediaDeviceSelect } from "@livekit/components-react";

/**
 * Pick the mic or camera during a call. Switches the live track straight away
 * (LiveKit's useMediaDeviceSelect); for the camera while it's off, the choice is
 * used the next time it's turned on. Must be inside <LiveKitRoom>.
 */
export function DeviceMenu({ kind, label }: { kind: "audioinput" | "videoinput"; label: string }) {
  const id = useId();
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind, requestPermissions: false });
  const fallback = kind === "audioinput" ? "Microphone" : "Camera";

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <select
        id={id}
        value={activeDeviceId}
        disabled={devices.length === 0}
        onChange={(e) => void setActiveMediaDevice(e.target.value)}
        className="min-h-11 w-full truncate rounded-xl bg-canvas px-3 text-[0.95rem] text-ink ring-1 ring-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
      >
        {devices.length === 0 && <option value="">No {fallback.toLowerCase()} found</option>}
        {devices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `${fallback} ${i + 1}`}
          </option>
        ))}
      </select>
    </div>
  );
}
