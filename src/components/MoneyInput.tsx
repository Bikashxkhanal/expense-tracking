'use client';

import * as React from 'react';
import {
  formatLiveAmountInput,
  paisaToInputString,
  parseMoney,
  type CurrencySymbol,
  type NumeralSystem,
} from '@/lib/money';
import { cn } from '@/lib/utils';

export interface MoneyInputProps {
  valuePaisa: number | null;
  onChangePaisa: (paisa: number | null) => void;
  symbol?: CurrencySymbol;
  numerals?: NumeralSystem;
  placeholder?: string;
  size?: 'md' | 'lg';
  autoFocus?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function MoneyInput({
  valuePaisa,
  onChangePaisa,
  symbol = 'Rs.',
  numerals = 'latin',
  placeholder = '0',
  size = 'md',
  autoFocus = false,
  disabled = false,
  id,
  className,
}: MoneyInputProps) {
  const [text, setText] = React.useState<string>(() =>
    paisaToInputString(valuePaisa, numerals)
  );
  const lastEmittedRef = React.useRef<number | null>(valuePaisa);

  // Sync external updates (e.g. reset after save or switching edited record)
  React.useEffect(() => {
    if (valuePaisa !== lastEmittedRef.current) {
      setText(paisaToInputString(valuePaisa, numerals));
      lastEmittedRef.current = valuePaisa;
    }
  }, [valuePaisa, numerals]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const formatted = formatLiveAmountInput(raw, numerals);
    setText(formatted);
    const parsed = parseMoney(formatted);
    lastEmittedRef.current = parsed;
    onChangePaisa(parsed);
  };

  return (
    <div
      className={cn(
        'flex items-center rounded-xl border border-border bg-surface px-3.5 transition-colors focus-within:border-accent',
        size === 'lg' ? 'h-14' : 'h-11 min-h-[44px]',
        disabled && 'opacity-50',
        className
      )}
    >
      <span
        className={cn(
          'mr-2 shrink-0 select-none font-medium text-muted',
          size === 'lg' ? 'text-lg' : 'text-sm'
        )}
      >
        {symbol}
      </span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoFocus={autoFocus}
        disabled={disabled}
        value={text}
        onChange={handleChange}
        placeholder={placeholder}
        className={cn(
          'w-full bg-transparent text-text placeholder:text-muted/60 focus:outline-none tabular-nums',
          size === 'lg' ? 'text-2xl font-semibold' : 'text-sm font-medium'
        )}
      />
    </div>
  );
}
