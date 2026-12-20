/** First-build loading screen: while a skin (or Paleo Earth) is built for the first time, the map stays black and a short list
 *  says what is being added. Each group is shown once; `finish` (or its time limit) hides it for good. */
export interface Step { id: string; text: string; done: boolean }
type Group = { steps: Step[]; timer: number };

const groups = new Map<string, Group>();
const finished = new Set<string>();
const early = new Map<string, Set<string>>();   // steps that completed before their group was shown
const listeners = new Set<() => void>();
let snapshot: Step[] = [];
const emit = () => { snapshot = [...groups.values()].flatMap((g) => g.steps); listeners.forEach((l) => l()); };

export const loading = {
  /** Shows a group (once): its steps in order; a step already reported done is ticked at once. */
  show(group: string, steps: [id: string, text: string][], limitMs = 12000) {
    if (finished.has(group) || groups.has(group)) return;
    const pre = early.get(group) ?? new Set();
    if (steps.every(([id]) => pre.has(id))) { finished.add(group); return; }   // everything was ready before it was needed
    groups.set(group, { steps: steps.map(([id, text]) => ({ id, text, done: pre.has(id) })), timer: window.setTimeout(() => loading.finish(group), limitMs) });
    emit();
  },
  done(group: string, id: string) {
    const g = groups.get(group);
    if (!g) { if (!finished.has(group)) (early.get(group) ?? early.set(group, new Set()).get(group)!).add(id); return; }
    const s = g.steps.find((x) => x.id === id);
    if (s && !s.done) { s.done = true; emit(); }
    if (g.steps.every((x) => x.done)) loading.finish(group);
  },
  finish(group: string) {
    finished.add(group);
    const g = groups.get(group);
    if (!g) return;
    clearTimeout(g.timer);
    groups.delete(group);
    setTimeout(emit, 250);   // let the last tick show
  },
  isFinished: (group: string) => finished.has(group),
  subscribe(l: () => void) { listeners.add(l); return () => void listeners.delete(l); },
  steps: () => snapshot,
};
