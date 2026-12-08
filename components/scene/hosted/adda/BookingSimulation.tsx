"use client";

import { useState } from 'react';
import { EventFlowDialog } from '../EventFlowDialog';

/** Host-review checkout with attendee-facing copy. Never loads a payment provider or collects bank details. */
export function BookingSimulation({ open, title, price, onSuccess, onCancel }: {
  open: boolean; title: string; price: string; onSuccess: () => void; onCancel: () => void;
}) {
  const [method, setMethod] = useState('UPI');
  return <EventFlowDialog open={open} title="Complete your booking" onClose={onCancel}>
    <h2 className="text-xl font-bold">{title}</h2>
    <p className="mt-2 text-3xl font-bold">{price}<span className="ml-2 text-base font-normal text-[var(--h-text-soft)]">Founder pass</span></p>
    <div role="group" aria-label="Payment method" className="mt-6 grid grid-cols-2 gap-3">
      {['UPI', 'Card'].map(option => <button key={option} type="button" aria-pressed={method === option} onClick={() => setMethod(option)} className={`min-h-12 rounded-xl border px-4 py-3 text-base font-semibold ${method === option ? 'border-[var(--h-accent)] bg-[var(--h-accent-soft)] text-[var(--h-accent)]' : 'border-[var(--h-rule-strong)] text-[var(--h-text-sub)]'}`}>{option}</button>)}
    </div>
    <p className="mt-3 text-base leading-relaxed text-[var(--h-text-soft)]">Pay by {method === 'UPI' ? 'UPI' : 'card'} to confirm your place.</p>
    <button type="button" onClick={onSuccess} className="mt-6 min-h-12 w-full rounded-xl bg-[#FAC775] px-4 py-3 font-bold text-[#141414] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FAC775]">Pay {price}</button>
    <button type="button" onClick={onCancel} className="mt-3 min-h-11 w-full rounded-lg border border-[var(--h-rule-strong)] px-3 py-2 text-base">Cancel</button>
  </EventFlowDialog>;
}
