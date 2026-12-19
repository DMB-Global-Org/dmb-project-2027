"use client";

import { useRef } from "react";
import { cn } from "cn";

const LENGTH = 6;

/**
 * One box per digit. Typing moves on, Backspace goes back, and pasting a whole
 * code (or accepting the one the phone offers from the message) fills them all.
 * `onChange` gets the digits typed so far; `onComplete` fires at the last one.
 */
export function CodeInput({
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
  label,
  digitLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  /** Names the group for screen readers. */
  label: string;
  /** Names one box, e.g. "Digit 3 of 6". */
  digitLabel: (n: number) => string;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  function focusBox(index: number) {
    boxes.current[Math.min(Math.max(index, 0), LENGTH - 1)]?.focus();
  }

  function apply(next: string, focusAt: number) {
    const digits = next.slice(0, LENGTH);
    onChange(digits);
    if (digits.length === LENGTH) {
      boxes.current[LENGTH - 1]?.blur();
      onComplete(digits);
    } else {
      focusBox(focusAt);
    }
  }

  return (
    <div role="group" aria-label={label} className="flex justify-between gap-2">
      {Array.from({ length: LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(node) => {
            boxes.current[index] = node;
          }}
          value={value[index] ?? ""}
          disabled={disabled}
          aria-label={digitLabel(index + 1)}
          aria-invalid={invalid || undefined}
          // The first box lets the phone offer the code from the message.
          autoComplete={index === 0 ? "one-time-code" : "off"}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={LENGTH}
          className={cn(
            "h-12 w-full min-w-0 max-w-12 rounded-lg border border-input bg-transparent text-center text-xl font-medium outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30",
          )}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            const typed = event.target.value.replace(/\D/g, "");
            if (!typed) {
              // Cleared by the keyboard: drop this digit.
              onChange(value.slice(0, index) + value.slice(index + 1));
              return;
            }
            // One digit typed, or several (paste, autofill): fill from here on.
            const next = (value.slice(0, index) + typed).slice(0, LENGTH);
            apply(next + value.slice(next.length), Math.min(next.length, LENGTH - 1));
          }}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !value[index]) {
              event.preventDefault();
              onChange(value.slice(0, Math.max(index - 1, 0)));
              focusBox(index - 1);
            } else if (event.key === "ArrowLeft") {
              focusBox(index - 1);
            } else if (event.key === "ArrowRight") {
              focusBox(index + 1);
            }
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
            if (!pasted) return;
            event.preventDefault();
            apply(pasted, Math.min(pasted.length, LENGTH - 1));
          }}
        />
      ))}
    </div>
  );
}
