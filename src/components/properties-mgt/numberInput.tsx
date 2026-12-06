"use client";

import { FocusEvent, InputHTMLAttributes, useEffect, useState } from "react";

/**
 * Numeric inputs on the unit and hall forms.
 *
 * A controlled `<input type="number">` bound to a number cannot be emptied
 * (`Number("") || 0` puts the 0 straight back), and React leaves a typed "05"
 * on screen because "05" == 5. So a field that starts at 0 appended to the 0
 * instead of replacing it. These fields are text inputs with a numeric
 * keyboard, drop leading zeros, may be empty while being edited, and select
 * their contents on focus so the first keystroke replaces the default.
 */

/** Keep digits (and, for money, one dot and two decimals); drop leading zeros. */
export function cleanNumberText(raw: string, decimal = false): string {
  let text = raw.replace(decimal ? /[^\d.]/g : /\D/g, "");
  if (decimal) {
    const dot = text.indexOf(".");
    if (dot !== -1) {
      text = text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, "").slice(0, 2);
    }
  }
  return text.replace(/^0+(?=\d)/, "");
}

/** Select the whole value on focus, so typing replaces a default. */
export const selectOnFocus = (e: FocusEvent<HTMLInputElement>) => e.currentTarget.select();

/** A stored amount as the text a money field starts with: zero shows as empty. */
export function editableMoney(value: string | number | null | undefined): string {
  if (value == null || value === "" || Number(value) === 0) return "";
  return String(value);
}

/** A money field's text as the API expects it: empty means zero. */
export function moneyOrZero(value: string | number | null | undefined): string {
  const text = value == null ? "" : String(value).trim();
  return text === "" || text === "." ? "0" : text;
}

const toText = (n: number | null | undefined) =>
  n == null || Number.isNaN(n) ? "" : String(n);

type NumberFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type" | "min" | "max"
> & {
  value: number | null | undefined;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Allow a decimal point (amounts); whole numbers otherwise. */
  decimal?: boolean;
};

/**
 * A number held as a number. Emptying it is allowed while typing; on blur it
 * settles on `min` (or the clamped value) and reports that.
 */
export default function NumberField({
  value,
  onChange,
  min = 0,
  max,
  decimal = false,
  onFocus,
  onBlur,
  ...rest
}: NumberFieldProps) {
  const [text, setText] = useState(toText(value));

  // Follow changes made elsewhere (a reset, a stepper), but leave the text
  // alone when it already means this value ("" while emptied, "2." mid-typing).
  useEffect(() => {
    setText((prev) => (Number(prev || 0) === (value ?? 0) ? prev : toText(value)));
  }, [value]);

  const clamp = (n: number) => Math.max(min, max == null ? n : Math.min(n, max));

  return (
    <input
      {...rest}
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      value={text}
      onFocus={(e) => {
        selectOnFocus(e);
        onFocus?.(e);
      }}
      onChange={(e) => {
        const next = cleanNumberText(e.target.value, decimal);
        if (next === "" || next === ".") {
          setText(next);
          return;
        }
        const n = Number(next);
        if (max != null && n > max) {
          setText(String(max));
          onChange(max);
          return;
        }
        setText(next);
        onChange(n);
      }}
      onBlur={(e) => {
        const n = clamp(text === "" || text === "." ? min : Number(text));
        setText(String(n));
        if (n !== value) onChange(n);
        onBlur?.(e);
      }}
    />
  );
}
