"use client";
import { useId } from 'react';
import type { EventPriceQuote } from '@/lib/client/eventRegistration';
import { formatRupees } from '@/lib/hostedEvents';

/** The quote is returned by SCENE; entering a code never creates a payment. */
export function EventCoupon({input,quote,error,busy,disabled,onInput,onApply,onRemove}: {
  input: string; quote: EventPriceQuote | null; error: string; busy: boolean; disabled: boolean;
  onInput: (value: string)=>void; onApply: ()=>void; onRemove: ()=>void;
}) {
  const id=useId(),applied=Boolean(quote?.couponCode);
  return <fieldset disabled={disabled} className="mt-4 min-w-0 border-t border-[var(--h-line)] pt-4">
    <label htmlFor={id} className="block text-sm font-semibold">Coupon code <span className="font-normal text-muted-foreground">(optional)</span></label>
    <div className="mt-2 flex gap-2">
      <input id={id} value={input} maxLength={32} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Enter code" aria-invalid={Boolean(error)} aria-describedby={error?`${id}-error`:undefined}
        onChange={e=>onInput(e.target.value.toUpperCase())} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!disabled&&input.trim())onApply();}}}
        className="min-h-12 min-w-0 flex-1 border border-[var(--h-line-strong)] bg-[var(--h-card)] px-3 py-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-[var(--h-accent)] disabled:opacity-60" />
      <button type="button" disabled={busy||!input.trim()} onClick={onApply} className="min-h-12 border border-[var(--h-line-strong)] px-4 text-base font-semibold disabled:opacity-50">{busy?'Checking…':'Apply'}</button>
    </div>
    {error&&<p id={`${id}-error`} role="alert" className="mt-2 text-sm text-[var(--h-maroon)]">{error}</p>}
    {(input||applied)&&<button type="button" onClick={onRemove} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Remove code</button>}
    {applied&&quote&&<div role="status" aria-live="polite" className="mt-2 border border-[var(--h-line-strong)] p-3 text-sm">
      <p className="font-semibold">{quote.couponCode} applied · You save {formatRupees(quote.discount)}</p>
      <dl className="mt-3 space-y-2"><div className="flex justify-between gap-3"><dt>Ticket price</dt><dd>{formatRupees(quote.baseAmount)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Discount</dt><dd>−{formatRupees(quote.discount)}</dd></div>
        <div className="flex justify-between gap-3 border-t border-[var(--h-line)] pt-2 text-base font-bold"><dt>Total to pay</dt><dd>{formatRupees(quote.amount)}</dd></div></dl>
    </div>}
  </fieldset>;
}
