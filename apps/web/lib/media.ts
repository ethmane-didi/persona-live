import {
  MediaDeviceFailure,
  VideoPresets,
  type AudioCaptureOptions,
  type VideoCaptureOptions,
} from "livekit-client";

/**
 * Browser audio processing for the mic. Echo cancellation matters most:
 * PersonaPlex hears you while it talks, so without it Lumi hears herself.
 */
export const MIC_PROCESSING = { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as const;

/** 960x540 is plenty for the agent's vision model and keeps upload bandwidth low. */
export const CAMERA_RESOLUTION = VideoPresets.h540.resolution;

/** What the device check picks, remembered for "Talk again". */
export type DevicePrefs = {
  micId?: string;
  cameraId?: string;
  cameraOn: boolean;
};

/** getUserMedia constraints for the device-check preview. */
export function micConstraints(micId?: string): MediaTrackConstraints {
  return { ...MIC_PROCESSING, ...(micId ? { deviceId: micId } : {}) };
}

export function cameraConstraints(cameraId?: string): MediaTrackConstraints {
  return {
    width: { ideal: CAMERA_RESOLUTION.width },
    height: { ideal: CAMERA_RESOLUTION.height },
    ...(cameraId ? { deviceId: cameraId } : { facingMode: "user" }),
  };
}

/** The same choices, in LiveKit's format, for joining the room. */
export function micCaptureOptions(prefs: DevicePrefs): AudioCaptureOptions {
  return { ...MIC_PROCESSING, ...(prefs.micId ? { deviceId: prefs.micId } : {}) };
}

export function cameraCaptureOptions(prefs: DevicePrefs): VideoCaptureOptions {
  return {
    resolution: CAMERA_RESOLUTION,
    ...(prefs.cameraId ? { deviceId: prefs.cameraId } : { facingMode: "user" }),
  };
}

export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/** A getUserMedia / LiveKit camera error, in plain words. */
export function mediaErrorMessage(kind: "microphone" | "camera", error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  switch (name) {
    case "NotAllowedError":
      return `${capitalize(kind)} access was blocked. Allow it for this site in your browser settings, then try again.`;
    case "NotFoundError":
    case "OverconstrainedError":
      return `No ${kind} found. Plug one in or pick another, then try again.`;
    case "NotReadableError":
      return `Your ${kind} is being used by another app. Close it and try again.`;
    default:
      return `Couldn't start your ${kind}${error instanceof Error && error.message ? `: ${error.message}` : "."}`;
  }
}

/** LiveKit's device failure (reported while joining the room), in plain words. */
export function deviceFailureMessage(failure?: MediaDeviceFailure, kind?: MediaDeviceKind): string {
  const device = kind === "videoinput" ? "camera" : "microphone";
  switch (failure) {
    case MediaDeviceFailure.PermissionDenied:
      return `${capitalize(device)} access was blocked. Allow it for this site in your browser settings, then try again.`;
    case MediaDeviceFailure.NotFound:
      return `No ${device} found. Plug one in and try again.`;
    case MediaDeviceFailure.DeviceInUse:
      return `Your ${device} is being used by another app. Close it and try again.`;
    default:
      return `Couldn't start your ${device}.`;
  }
}

/** Mic and camera need a secure page (https or localhost). */
export function mediaUnavailableMessage(): string | null {
  // mediaDevices is undefined on insecure (non-https, non-localhost) pages, despite its type.
  if (typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function") return null;
  return "Your browser blocks the mic and camera on this page. Open it over https or on localhost.";
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
