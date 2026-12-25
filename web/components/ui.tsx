"use client";

import { useEffect, useState } from "react";

type Toast = { text: string; action?: { label: string; run: () => void }; bad?: boolean };
let show: ((t: Toast) => void) | undefined;
export const toast = (t: Toast | string) => show?.(typeof t === "string" ? { text: t } : t);

export function Toaster() {
  const [t, setT] = useState<Toast | null>(null);
  useEffect(() => {
    show = setT;
    return () => void (show = undefined);
  }, []);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), t.action || t.bad ? 6000 : 2500);
    return () => clearTimeout(id);
  }, [t]);
  return (
    <div className="toast-wrap" role="status">
      {t && (
        <div className={`toast ${t.bad ? "bad" : ""}`}>
          {t.text}
          {t.action && (
            <button
              onClick={() => {
                t.action?.run();
                setT(null);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Number box that lets you clear and retype, and only reports values inside the range. */
export function NumberInput(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  const { label, value, min, max, step = 1, onChange } = props;
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        value={text ?? value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== "" && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setText(null)}
      />
    </label>
  );
}

export function Check(props: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  );
}
