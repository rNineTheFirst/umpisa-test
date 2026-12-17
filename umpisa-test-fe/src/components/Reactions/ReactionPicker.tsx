import { useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "@rnine/ninesync";
import { REACTIONS, type Reaction, type ReactionCounts } from "../../modules/posts/api";
import "./Reactions.scss";

const CYCLE_MS = 140;

/**
 * Reactions for a post or comment (a custom component):
 * - Each emoji that has reactions, with its count. Clicking the counts opens
 *   who reacted (`onShowReactors`).
 * - A trigger showing your reaction, or a random emoji when you have none. On
 *   hover it cycles quickly through the emojis (not with reduced motion) and
 *   opens the picker; click or Enter opens it too (touch, keyboard), and
 *   doesn't close it (with a mouse, the hover has opened it already). Escape,
 *   clicking outside or moving the mouse away closes it.
 * - Picking an emoji reacts and closes the picker; picking the one you have
 *   removes it. Without `onReact` (logged out, TEMP) only the counts show.
 */
const ReactionPicker = ({
  counts,
  mine,
  onReact,
  onShowReactors,
  label,
}: {
  counts: ReactionCounts;
  mine: Reaction | null;
  onReact?: (reaction: Reaction | null) => void;
  onShowReactors: () => void;
  /** What is reacted to, for screen readers: "post", "comment". */
  label: string;
}) => {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [cycling, setCycling] = useState(false);
  const [shown, setShown] = useState(() => Math.floor(Math.random() * REACTIONS.length));
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  // Quick cycle through the emojis while hovered.
  useEffect(() => {
    if (!cycling || reduced) return;
    const timer = setInterval(() => setShown((i) => (i + 1) % REACTIONS.length), CYCLE_MS);
    return () => clearInterval(timer);
  }, [cycling, reduced]);

  // Escape and clicks outside close the picker.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const total = Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);
  const withCounts = REACTIONS.filter((r) => (counts[r.id] ?? 0) > 0);
  const trigger = mine ? REACTIONS.find((r) => r.id === mine)! : REACTIONS[shown];

  const pick = (id: Reaction) => {
    setOpen(false);
    setCycling(false);
    onReact?.(id === mine ? null : id);
  };

  return (
    <div
      ref={root}
      className="ump-reactions"
      onPointerEnter={(e) => {
        if (!onReact || e.pointerType !== "mouse") return;
        setCycling(true);
        setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        setCycling(false);
        setOpen(false);
      }}
    >
      {onReact && (
        <button
          type="button"
          className={`ump-reactions__trigger${mine ? " ump-reactions__trigger--mine" : ""}`}
          aria-haspopup="true"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={mine ? `Your reaction: ${trigger.label}. Change reaction to this ${label}` : `React to this ${label}`}
          onClick={() => setOpen(true)}
        >
          <span aria-hidden="true">{trigger.emoji}</span>
        </button>
      )}
      {withCounts.length > 0 && (
        <button
          type="button"
          className="ump-reactions__counts"
          onClick={onShowReactors}
          aria-label={`${total} reactions. Show who reacted`}
        >
          {withCounts.map((r) => (
            <span key={r.id} className={r.id === mine ? "ump-reactions__count--mine" : undefined}>
              {r.emoji} {counts[r.id]}
            </span>
          ))}
        </button>
      )}
      {open && onReact && (
        <div id={menuId} className="ump-reactions__picker" role="group" aria-label={`Reactions for this ${label}`}>
          {REACTIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`ump-reactions__option${r.id === mine ? " ump-reactions__option--mine" : ""}`}
              aria-pressed={r.id === mine}
              aria-label={r.label}
              title={r.label}
              onClick={() => pick(r.id)}
            >
              <span aria-hidden="true">{r.emoji}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ReactionPicker;
