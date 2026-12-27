import { useEffect, useRef, useState } from "react";

export type CopyState<K extends string> = K | "failed" | null;

/** Shared clipboard copy + timed feedback. `state` holds the key that was
 * copied, "failed" when the write was rejected, or null after the reset. */
export function useCopyFeedback<K extends string = "default">(resetMs = 2200) {
  const [state, setState] = useState<CopyState<K>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (key: K, text: string): Promise<boolean> => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      setState(key);
      ok = true;
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(null), resetMs);
    return ok;
  };
  return { state, failed: state === "failed", copy };
}
