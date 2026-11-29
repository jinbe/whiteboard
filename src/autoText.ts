import type { BoardNode } from "./model.ts";
import { boundsOf } from "./geometry.ts";

export type AutoTextState =
  | "off"
  | "ready"
  | "waiting"
  | "working"
  | "unrecognized"
  | "converted"
  | "error";
export function nearbyInk(nodes: BoardNode[], next: BoardNode) {
  const bounds = boundsOf(nodes);
  if (!bounds) return true;
  const margin = Math.max(60, Math.min(180, Math.max(bounds.h, next.h) * 0.8));
  return (
    next.x <= bounds.x + bounds.w + margin &&
    next.x + next.w >= bounds.x - margin &&
    next.y <= bounds.y + bounds.h + margin &&
    next.y + next.h >= bounds.y - margin
  );
}

// Keep failed partial words so a pause between letters does not lose their context.
export function createAutoTextQueue({
  lookup,
  recognize,
  onState,
  delay = 1800,
  schedule = setTimeout,
  cancel = clearTimeout,
}: {
  lookup: (id: string) => BoardNode | undefined;
  recognize: (ids: string[], current: () => boolean) => Promise<boolean>;
  onState: (state: AutoTextState) => void;
  delay?: number;
  schedule?: typeof setTimeout;
  cancel?: typeof clearTimeout;
}) {
  let enabled = false,
    writing = false,
    running = false,
    disposed = false,
    revision = 0;
  let pending: string[] = [],
    timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    if (timer !== undefined) cancel(timer);
    timer = undefined;
  };
  const arm = () => {
    clear();
    if (enabled && !writing && pending.length && !disposed) {
      onState("waiting");
      timer = schedule(() => {
        timer = undefined;
        void flush();
      }, delay);
    }
  };
  async function flush() {
    clear();
    if (!enabled || writing || running || disposed) return;
    pending = pending.filter((id) => lookup(id)?.type === "stroke");
    if (!pending.length) {
      onState("ready");
      return;
    }
    const batch = [...pending],
      ticket = revision;
    running = true;
    onState("working");
    let success = false,
      failed = false;
    try {
      success = await recognize(
        batch,
        () => !disposed && enabled && ticket === revision,
      );
    } catch {
      failed = true;
    } finally {
      running = false;
    }
    if (disposed || !enabled) return;
    if (success) pending = pending.filter((id) => !batch.includes(id));
    if (pending.some((id) => !batch.includes(id)) || ticket !== revision) arm();
    else onState(success ? "converted" : failed ? "error" : "unrecognized");
  }
  return {
    setEnabled(value: boolean) {
      enabled = value;
      revision++;
      clear();
      if (!value) pending = [];
      onState(value ? "ready" : "off");
    },
    begin() {
      writing = true;
      revision++;
      clear();
      if (enabled) onState("waiting");
    },
    add(node: BoardNode) {
      writing = false;
      if (!enabled || disposed) return;
      const previous = pending
        .map(lookup)
        .filter((n): n is BoardNode => Boolean(n));
      if (!nearbyInk(previous, node)) pending = [];
      pending = [...new Set([...pending, node.id])];
      arm();
    },
    cancelStroke() {
      writing = false;
      arm();
    },
    retry() {
      void flush();
    },
    dispose() {
      disposed = true;
      revision++;
      clear();
      pending = [];
    },
  };
}
