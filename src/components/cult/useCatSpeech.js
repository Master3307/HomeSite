import { useEffect, useMemo, useRef, useState } from "react";

/*
 * LobbyCat's voice: one thing at a time, never a pile of leftovers.
 *
 *   say(["Hi!", "I'm LobbyCat."], { priority })
 *     - a question is open: not said (petting still gives hearts)
 *     - in the middle of several lines: they are finished, the new one is dropped
 *     - during a single line: the new one takes over once that could be read
 *     - priority "low" is only said when the cat is quiet
 *     - priority "now" takes over at once (not from a question)
 *   ask({ text, choices: [{ id, label, emoji }], onAnswer(id) })
 *     waits until the cat is quiet, then stays until it's answered
 *   busy()   talking, asking or about to
 */

const LEAVE_MS = 220;
const GAP_MS = 160;
const MIN_READ_MS = 1400;

function durationFor(text) {
  return Math.min(7000, Math.max(2600, 1800 + text.length * 55));
}

export function useCatSpeech() {
  const [current, setCurrent] = useState(null);
  const timersRef = useRef(new Set());

  const api = useMemo(() => {
    let shown = null;
    let shownAt = 0;
    let gap = false;
    let lines = [];
    let question = null;
    let lastId = 0;

    const later = (fn, ms) => {
      const timer = setTimeout(() => {
        timersRef.current.delete(timer);
        fn();
      }, ms);
      timersRef.current.add(timer);
    };

    function show(item) {
      shown = item;
      setCurrent(item);
    }

    function next() {
      gap = false;
      let item = lines.shift();
      if (!item && question) {
        item = question;
        question = null;
      }
      if (!item) return;
      shownAt = Date.now();
      show({ id: ++lastId, ...item });
      const { id } = shown;
      if (!item.choices) later(() => leave(id), durationFor(item.text));
    }

    function leave(id) {
      if (shown?.id !== id || shown.leaving) return;
      show({ ...shown, leaving: true });
      later(() => {
        gap = true;
        show(null);
        later(next, GAP_MS);
      }, LEAVE_MS);
    }

    const busy = () => Boolean(shown || gap || lines.length || question);
    const start = () => !shown && !gap && next();

    return {
      busy,
      say(texts, { priority = "high" } = {}) {
        const asking = question || (shown?.choices && !shown.leaving);
        const now = priority === "now";
        if (asking || (lines.length && !now) || (priority === "low" && busy())) return false;
        lines = texts.map((text) => ({ text }));
        if (shown && !shown.leaving) {
          const { id } = shown;
          later(() => leave(id), now ? 0 : Math.max(0, MIN_READ_MS - (Date.now() - shownAt)));
        }
        start();
        return true;
      },
      ask(item) {
        if (question || (shown?.choices && !shown.leaving)) return false;
        question = item;
        start();
        return true;
      },
      answer(id, choice) {
        if (shown?.id !== id || shown.leaving) return;
        const { onAnswer } = shown;
        leave(id);
        onAnswer?.(choice);
      },
    };
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  return { current, ...api };
}
