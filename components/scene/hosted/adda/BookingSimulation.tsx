"use client";

import { useState } from 'react';
import { EventFlowDialog } from '../EventFlowDialog';

/** A clearly labelled visual demo; never loads a payment provider or collects bank details. */
export function BookingSimulation({ open, title, price, onSuccess, onCancel, onFailure }: {
  open: boolean; title: string; price: string; onSuccess: () => void; onCancel: () => void; onFailure: () => void;
}) {
  const [method, setMethod] = useState('UPI');
  return <EventFlowDialog open={open} title="Payment simulation" onClose={onCancel}>
    <p className="mb-4 rounded-lg border border-[var(--h-accent)] bg-[var(--h-accent-soft)] px-3 py-2 text-base text-[var(--h-accent)]">Demo only · No real money, bank details or payment app needed.</p>
    <h2 className="text-xl font-bold">{title}</h2>
    <p className="mt-2 text-3xl font-bold">{price}<span className="ml-2 text-base font-normal text-[var(--h-text-soft)]">Sample founder pass</span></p>
    <div role="group" aria-label="Sample payment method" className="mt-6 grid grid-cols-2 gap-3">
      {['UPI', 'Card'].map(option => <button key={option} type="button" aria-pressed={method === option} onClick={() => setMethod(option)} className={`min-h-12 rounded-xl border px-4 py-3 text-base font-semibold ${method === option ? 'border-[var(--h-accent)] bg-[var(--h-accent-soft)] text-[var(--h-accent)]' : 'border-[var(--h-rule-strong)] text-[var(--h-text-sub)]'}`}>{option}</button>)}
    </div>
    <p className="mt-3 text-base leading-relaxed text-[var(--h-text-soft)]">This demonstrates the {method === 'UPI' ? 'UPI' : 'card'} payment step. After approval, attendees will complete a secure Razorpay checkout.</p>
    <button type="button" onClick={onSuccess} className="mt-6 min-h-12 w-full rounded-xl bg-[#FAC775] px-4 py-3 font-bold text-[#141414] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FAC775]">Simulate successful payment · {price}</button>
    <div className="mt-3 grid grid-cols-2 gap-3 text-base">
      <button type="button" onClick={onFailure} className="min-h-11 rounded-lg border border-[var(--h-rule-strong)] px-3 py-2">Try a failed payment</button>
      <button type="button" onClick={onCancel} className="min-h-11 rounded-lg border border-[var(--h-rule-strong)] px-3 py-2">Cancel preview payment</button>
    </div>
  </EventFlowDialog>;
}
