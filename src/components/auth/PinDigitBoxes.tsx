import React, { useEffect, useRef } from 'react';

interface PinDigitBoxesProps {
  value: string;
  onChange: (nextValue: string) => void;
  onAutoSubmit?: (completedPin: string) => void;
  onEnterSubmit?: () => void;
  length?: number;
  autoSubmitLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  idPrefix?: string;
  label?: string;
}

export const PinDigitBoxes: React.FC<PinDigitBoxesProps> = ({
  value,
  onChange,
  onAutoSubmit,
  onEnterSubmit,
  length = 6,
  autoSubmitLength = 6,
  autoFocus = false,
  disabled = false,
  idPrefix = 'pnap-pin-digit',
  label = 'PIN numérico de 6 dígitos'
}) => {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const lastSubmittedRef = useRef<string | null>(null);

  const digits = Array.from({ length }, (_, idx) => value[idx] || '');

  useEffect(() => {
    if (!autoFocus || disabled) return;
    const targetIdx = Math.min(value.length, length - 1);
    const timer = window.setTimeout(() => {
      inputRefs.current[targetIdx]?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [autoFocus, disabled, length]);

  useEffect(() => {
    if (value.length < autoSubmitLength) {
      lastSubmittedRef.current = null;
      return;
    }
    if (
      onAutoSubmit &&
      !disabled &&
      value.length === autoSubmitLength &&
      /^\d+$/.test(value) &&
      lastSubmittedRef.current !== value
    ) {
      lastSubmittedRef.current = value;
      onAutoSubmit(value);
    }
  }, [value, autoSubmitLength, disabled, onAutoSubmit]);

  const setDigitAt = (index: number, nextChar: string) => {
    const arr = Array.from({ length }, (_, i) => value[i] || '');
    arr[index] = nextChar;
    const joined = arr.join('').replace(/\D/g, '').slice(0, length);
    onChange(joined);
    return joined;
  };

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    inputRefs.current[clamped]?.focus();
  };

  const handleInputChange = (index: number, raw: string) => {
    if (disabled) return;
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      setDigitAt(index, '');
      return;
    }

    // Se o utilizador colou ou preencheu vários dígitos num único campo
    if (clean.length > 1) {
      const merged = `${value.slice(0, index)}${clean}`.replace(/\D/g, '').slice(0, length);
      onChange(merged);
      focusBox(Math.min(length - 1, index + clean.length));
      return;
    }

    const activeSlot = Math.min(index, value.length);
    setDigitAt(activeSlot, clean);
    if (activeSlot < length - 1) {
      focusBox(activeSlot + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      if (digits[index]) {
        setDigitAt(index, '');
        focusBox(index);
      } else if (index > 0) {
        setDigitAt(index - 1, '');
        focusBox(index - 1);
      }
      return;
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusBox(index - 1);
      return;
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusBox(index + 1);
      return;
    }

    if (e.key === 'Home') {
      e.preventDefault();
      focusBox(0);
      return;
    }

    if (e.key === 'End') {
      e.preventDefault();
      focusBox(Math.min(length - 1, value.length));
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      onEnterSubmit?.();
    }
  };

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    const startIdx = index === 0 || value.length === 0 ? 0 : Math.min(index, value.length);
    const merged = `${value.slice(0, startIdx)}${pasted}`.replace(/\D/g, '').slice(0, length);
    onChange(merged);
    focusBox(Math.min(length - 1, merged.length));
  };

  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-6 gap-2 sm:gap-2.5 w-full"
    >
      {digits.map((digit, idx) => {
        const isFilled = Boolean(digit);
        return (
          <input
            key={idx}
            id={`${idPrefix}-${idx}`}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            value={digit}
            disabled={disabled}
            aria-label={`Dígito ${idx + 1} de ${length}`}
            onFocus={(e) => {
              e.currentTarget.select();
            }}
            onChange={(e) => handleInputChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={(e) => handlePaste(idx, e)}
            className={`pnap-pin-input h-12 sm:h-13 w-full rounded-xl text-center text-xl font-bold text-white caret-sky-300 font-pnap-mono tabular-nums disabled:opacity-50 ${
              isFilled ? 'pnap-pin-input-filled' : ''
            }`}
          />
        );
      })}
    </div>
  );
};
