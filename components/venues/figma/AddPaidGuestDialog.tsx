'use client'

import { useCallback, useRef, useState, type FormEvent } from 'react'
import Dialog from './Dialog'
import { formatRupees } from '@/lib/hostedEvents'
import type { EventHostApi, HostEvent } from '@/lib/client/eventHostApi'

export function AddPaidGuestDialog({ event, api, onClose, onAdded }: {
  event: HostEvent
  api: EventHostApi
  onClose: () => void
  onAdded: () => void
}) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState(event.pricePaise)
  const [received, setReceived] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const submission = useRef<{ fingerprint: string; requestId: string } | null>(null)
  const prices = [...new Set([event.pricePaise, ...(event.manualPriceOptionsPaise ?? [])])]
  const close = useCallback(() => { if (!inFlight.current) onClose() }, [onClose])
  const field = 'mt-2 min-h-12 w-full border-2 border-ink bg-paper px-3 py-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flame'

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true); setError('')
    // Retries reuse their reference; a changed form is a new request.
    const fingerprint = JSON.stringify([name.trim(), phone.trim(), amount])
    if (submission.current?.fingerprint !== fingerprint)
      submission.current = { fingerprint, requestId: crypto.randomUUID() }
    try {
      await api.addGuest(event.id, { requestId: submission.current.requestId, name, phone, amountPaise: amount, paymentReceived: received })
      onAdded()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not add this guest. Please retry.')
    } finally { inFlight.current = false; setBusy(false) }
  }

  return <Dialog title="Add a paid guest" description={event.title} onClose={close}>
    <form onSubmit={submit} className="space-y-5" aria-busy={busy}>
      <p className="text-base leading-6 text-ink">For on-spot guests who paid you directly through GPay or UPI.</p>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <label className="block text-base font-medium text-ink">Guest name
          <input data-autofocus name="name" autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} className={field} />
        </label>
        <label className="block text-base font-medium text-ink">Mobile number
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={24} placeholder="10-digit Indian mobile number" value={phone} onChange={e => setPhone(e.target.value)} className={field} />
        </label>
        <label className="block text-base font-medium text-ink">Amount received
          <select name="amount" value={amount} onChange={e => setAmount(Number(e.target.value))} className={field}>
            {prices.map(price => <option key={price} value={price}>{formatRupees(price)}{price === event.pricePaise ? ' · standard' : ' · discounted'}</option>)}
          </select>
        </label>
        <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2 text-base leading-6 text-ink">
          <input type="checkbox" name="paymentReceived" required checked={received} onChange={e => setReceived(e.target.checked)} className="mt-1 size-5 shrink-0 accent-flame" />
          <span>I have received {formatRupees(amount)} directly from this guest.</span>
        </label>
      </fieldset>
      <p className="text-base leading-6 text-stone">This adds their ticket and updates your totals. Check them in separately when they arrive.</p>
      {error && <p role="alert" className="border-l-4 border-flame bg-sand p-3 text-base leading-6 text-ink">{error}</p>}
      <button disabled={busy} type="submit" className="press min-h-12 w-full border-2 border-ink bg-flame px-4 py-3 font-head text-base text-white shadow-hard-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flame disabled:opacity-60">{busy ? 'Adding guest…' : 'Add paid guest'}</button>
    </form>
  </Dialog>
}
