"use client";

import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import type { Profile } from "@/components/venues/figma/AuthModal";
import { RegistrationError, clearStoredTicketToken, readStoredTicketToken, storeTicketToken, type CreatedRegistration, type EventPriceQuote, type RegistrationDetails } from "@/lib/client/eventRegistration";
import { mockAttendeeAuth } from "@/lib/client/attendeeAuth";
import { eventTicketLocation } from "@/lib/eventTicketLocation";
import { eventPath } from "@/lib/seo";
import { hostedMockTicketHref, type HostedPreviewRoutes } from "@/lib/addaReview";
import { fetchMyEventTickets } from "@/lib/client/myEventTickets";
import { trackHostedStage, trackHostedPurchase } from '@/lib/client/hostedEventAnalytics';
import { openRazorpayCheckout, type RazorpaySuccessResponse } from "@/lib/client/razorpay";
import { flowReducer, initialFlow } from "@/lib/client/registrationFlow";
import { formatRupees, seatSummary, type HostedEventDetail, type HostedEventInfo } from "@/lib/hostedEvents";
import { REGISTER_OPEN_EVENT, RegisterBar } from "./RegisterBar";
import { useHostedAuth } from "./hostedAuth";
import { useHostedSeatStats } from "./HostedSeatStats";
import { ReaderPass } from "./ReaderPass";
import { AttendeeForm } from "./AttendeeForm";
import { EventFlowDialog } from "./EventFlowDialog";
import { EventCoupon } from "./EventCoupon";
import { BookingSimulation } from "./adda/BookingSimulation";
import { chapterBookingNotice } from '@/lib/chapterBookingNotice';
import { BookingClosedNotice } from './BookingClosedNotice';

const action = "mt-4 min-h-12 w-full border border-[var(--h-ink)] bg-[var(--h-ink)] px-4 py-3 font-mono text-sm font-bold text-[var(--h-on-ink)] hover:bg-[var(--h-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--h-accent)] disabled:opacity-60";

/** One attendee popup → OTP → the real Razorpay sheet → a separate, verified ticket page. */
/**
 * `pass` swaps the opening card for an event's own design; `name` is what the
 * card sells ("reader pass", "seat") and appears in the dialog copy.
 */
export interface HostedPassSlot {
  name: string;
  render: (hosted: HostedEventInfo, onSwipe: () => void) => ReactNode;
  /** The phone bar's line under the price, and its button. */
  barNote?: string;
  barCta?: string;
}

const READER_PASS: HostedPassSlot = { name: "reader pass", render: (hosted, onSwipe) => <ReaderPass hosted={hosted} onSwipe={onSwipe} /> };

export function HostedRegistration({ event, api: apiKind, anchorId, pass = READER_PASS, previewRoutes }: { event: HostedEventDetail; api: "http" | "mock"; anchorId: string; pass?: HostedPassSlot; previewRoutes?: HostedPreviewRoutes }) {
  const { hosted, api, refresh } = useHostedSeatStats();
  const { profile, acceptVerifiedProfile } = useHostedAuth();
  const seat = seatSummary(hosted, event.endAt, undefined, event.status);
  const [state, dispatch] = useReducer(flowReducer, seat, s => initialFlow(s, null));
  const [open, setOpen] = useState(false);
  const [couponInput,setCouponInput]=useState('');
  const [priceQuote,setPriceQuote]=useState<EventPriceQuote|null>(null);
  const [couponError,setCouponError]=useState('');
  const [quoting,setQuoting]=useState(false);
  const quoteAttempt=useRef(0);
  const couponUnapplied=Boolean(couponInput.trim())&&priceQuote?.couponCode!==couponInput.trim().toUpperCase();
  const price = formatRupees(state.registration?.amount ?? priceQuote?.amount ?? hosted.pricePaise);
  function editCoupon(value: string) { quoteAttempt.current++;setCouponInput(value);setPriceQuote(null);setCouponError('');setQuoting(false); }
  async function applyCoupon() {
    const version=++quoteAttempt.current;setQuoting(true);setCouponError('');
    try {const result=await api.quote(couponInput);if(version===quoteAttempt.current&&mounted.current){setPriceQuote(result);setCouponInput(result.couponCode??'');}}
    catch(error){if(version===quoteAttempt.current&&mounted.current){setPriceQuote(null);setCouponError(error instanceof Error?error.message:'Could not check this code. Try again.');}}
    finally{if(version===quoteAttempt.current&&mounted.current)setQuoting(false);}
  }

  const [forceOtp, setForceOtp] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const [existingToken, setExistingToken] = useState<string | null>(null);
  const [checkingTicket, setCheckingTicket] = useState(true);
  const [previewPaymentOpen, setPreviewPaymentOpen] = useState(false);
  const previewPayment = useRef<{ success: () => void; cancel: () => void; fail: () => void } | null>(null);
  const creating = useRef(false);
  const checkout = useRef(false);
  const verifying = useRef(false);
  const attempt = useRef(0);
  const paymentRef = useRef<RazorpaySuccessResponse | null>(null);
  const mounted = useRef(true);
  const viewed = useRef(false);
  useEffect(() => { if (apiKind === 'http' && !viewed.current) { viewed.current = true; trackHostedStage('view_item', { eventId: event.id, amountPaise: hosted.pricePaise }); } }, [apiKind, event.id, hosted.pricePaise]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    dispatch({ type: "seat_changed", state: seat.state });
    if (seat.state !== 'open' && !state.registration) setOpen(false);
  }, [seat.state, state.registration]);

  const ticketHref = useCallback((token: string, fresh = false) => {
    const path = apiKind === "mock" ? hostedMockTicketHref(previewRoutes?.ticket ?? '/dev/hosted-ticket', token, event.id) : eventTicketLocation(event, token);
    return path + (fresh ? "&new=1" : "");
  }, [apiKind, event, previewRoutes?.ticket]);
  function openTicket(token: string, fresh = false) {
    // Full navigation prevents analytics on the previous public page seeing a bearer URL.
    window.location.assign(ticketHref(token, fresh));
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      if (apiKind === "http") {
        // Only the authenticated account's registration counts as "you're
        // registered". Browser storage is not proof of ownership on a shared device.
        try {
          const own = (await fetchMyEventTickets()).find(t => t.eventId === event.id && t.ticket.status === "confirmed");
          if (active) setExistingToken(own?.ticketToken ?? null);
        } catch { /* Server create still protects against duplicate payments. */ }
      } else {
        const token = readStoredTicketToken(event.id);
        if (token) {
        try {
          const ticket = await api.getTicket(token);
          if (ticket?.status === "confirmed") { if (active) setExistingToken(token); }
          else if (readStoredTicketToken(event.id) === token) clearStoredTicketToken(event.id);
        } catch { /* Keep the private token during network trouble; API still guards duplicates. */ }
        }
      }
      if (active) setCheckingTicket(false);
    })();
    return () => { active = false; };
  }, [api, apiKind, event.id, profile?.phone]);

  const startRegistration = useCallback(() => {
    if (existingToken) { window.location.assign(ticketHref(existingToken)); return; }
    if (state.busy || (seat.state !== "open" && !state.registration)) return;
    if (!open && apiKind === 'http') trackHostedStage('scene_registration_open', { eventId: event.id, amountPaise: hosted.pricePaise });
    if (state.step === "idle") dispatch({ type: "prefill", details: { name: profile?.name ?? "", email: profile?.email ?? "", phone: profile?.phone ?? "" } });
    setOpen(true);
  }, [existingToken, ticketHref, profile, state.busy, state.step, state.registration, seat.state, open, apiKind, event.id, hosted.pricePaise]);
  useEffect(() => {
    window.addEventListener(REGISTER_OPEN_EVENT, startRegistration);
    return () => window.removeEventListener(REGISTER_OPEN_EVENT, startRegistration);
  }, [startRegistration]);

  function closeDialog() { attempt.current++; setOpen(false); }
  function finishPreviewPayment(result: 'success' | 'cancel' | 'fail') {
    const pending = previewPayment.current;
    if (!pending) return;
    previewPayment.current = null;
    setPreviewPaymentOpen(false);
    pending[result]();
  }

  async function ready(details: RegistrationDetails, whatsappOptIn: boolean, verified?: Profile) {
    if (creating.current || checkout.current || verifying.current) return;
    if (apiKind === 'http') trackHostedStage('scene_details_completed', { eventId: event.id, amountPaise: hosted.pricePaise });
    if (verified) { acceptVerifiedProfile(verified); setForceOtp(false); }
    creating.current = true;
    const current = attempt.current;
    dispatch({ type: "prefill", details });
    dispatch({ type: "busy", busy: true });
    try {
      // Session phone and amount are authoritative on the server, never client-submitted.
      const registration = await api.create({ name: details.name, email: details.email, whatsappOptIn, ...(priceQuote?.couponCode?{couponCode:priceQuote.couponCode}:{}), expectedAmount:priceQuote?.amount??hosted.pricePaise });
      if (!mounted.current) return;
      dispatch({ type: "registration_created", registration });
      if (apiKind === 'http') trackHostedStage('begin_checkout', { eventId: event.id, amountPaise: registration.amount });
      if (current === attempt.current) void pay(registration, details);
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof RegistrationError && error.status === 401) {
        setForceOtp(true); setFormVersion(n => n + 1);
        dispatch({ type: "error", message: "Your sign-in expired. Verify your WhatsApp number again to continue." });
      } else if (error instanceof RegistrationError && error.soldOut) {
        dispatch({ type: "sold_out" }); void refresh();
      } else if (error instanceof RegistrationError && error.existingTicketToken) {
        storeTicketToken(event.id, error.existingTicketToken);
        openTicket(error.existingTicketToken);
      } else dispatch({ type: "error", message: error instanceof Error ? error.message : "Couldn't start payment. Try again." });
    } finally { creating.current = false; }
  }

  async function confirmPaymentWith(registrationToken: string, payment: RazorpaySuccessResponse, amountPaise: number) {
    if (verifying.current) return;
    verifying.current = true;
    dispatch({ type: "busy", busy: true });
    try {
      const { ticket, ticketToken } = await api.verify({ registrationToken, ...payment });
      storeTicketToken(event.id, ticketToken);
      dispatch({ type: "confirmed", ticket });
      if (apiKind === 'http') await trackHostedPurchase({ eventId: event.id, amountPaise }, payment.razorpay_payment_id);
      void refresh();
      openTicket(ticketToken, true);
    } catch (error) {
      dispatch({ type: "verify_failed", message: error instanceof Error ? error.message : "Network" });
      setOpen(true);
    } finally { verifying.current = false; }
  }

  async function pay(registration: CreatedRegistration, details = state.details) {
    if (checkout.current || verifying.current) return;
    checkout.current = true;
    dispatch({ type: "busy", busy: true });
    // Remove the form's focus trap before the provider opens its own payment dialog.
    setOpen(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const onSuccess = (response: RazorpaySuccessResponse) => {
      checkout.current = false;
      paymentRef.current = response;
      dispatch({ type: "payment_succeeded", paymentId: response.razorpay_payment_id });
      void confirmPaymentWith(registration.registrationToken, response, registration.amount);
    };
    let failureMessage: string | null = null;
    const onDismiss = () => {
      checkout.current = false;
      if (paymentRef.current) return;
      if (apiKind === 'http') trackHostedStage('scene_checkout_dismissed', { eventId: event.id, amountPaise: registration.amount });
      if (failureMessage) dispatch({ type: "payment_failed", message: failureMessage });
      else dispatch({ type: "payment_dismissed" });
      setOpen(true);
    };
    // Razorpay may keep its sheet open for another payment attempt after failure.
    // Do not open our focus-trapped dialog over the provider's retry screen.
    const onFailed = (message: string) => { failureMessage = message; if (apiKind === 'http') trackHostedStage('scene_payment_failed', { eventId: event.id, amountPaise: registration.amount }); };
    // Let the closing popup release focus and the mobile keyboard before checkout.
    await new Promise<void>(resolve => window.setTimeout(resolve, 220));
    if (!mounted.current) { checkout.current = false; return; }
    if (apiKind === "mock") {
      if (previewRoutes) {
        previewPayment.current = {
          success: () => onSuccess({ razorpay_order_id: registration.orderId, razorpay_payment_id: 'pay_mock', razorpay_signature: 'sig_mock' }),
          cancel: onDismiss,
          fail: () => { onFailed('Payment could not be completed. Please try again.'); onDismiss(); },
        };
        setPreviewPaymentOpen(true);
        return;
      }
      if (window.confirm(`DESIGN PREVIEW ONLY: simulate payment of ${price}?\nOK = simulate success, Cancel = dismiss. No real charge.`)) onSuccess({ razorpay_order_id: registration.orderId, razorpay_payment_id: "pay_mock", razorpay_signature: "sig_mock" });
      else onDismiss();
      return;
    }
    try {
      await openRazorpayCheckout({ keyId: registration.keyId, orderId: registration.orderId, amount: registration.amount, currency: registration.currency, name: "SCENE", description: event.title, prefill: { name: details.name, email: details.email, contact: details.phone }, onSuccess, onDismiss, onFailed });
    } catch (error) { onFailed(error instanceof Error ? error.message : "Couldn't open payment. Try again."); onDismiss(); }
  }

  const canRegister = (seat.state === 'open' || Boolean(state.registration)) && ["idle", "details", "paying", "confirming"].includes(state.step);
  const closedNotice = hosted.registrationState === 'closed' && seat.state === 'closed' ? chapterBookingNotice(event) : null;
  return <>
    <section id={anchorId} aria-labelledby="hosted-registration-title" className="scroll-mt-20">
      <h2 id="hosted-registration-title" className="sr-only">Registration</h2>
      {closedNotice && <BookingClosedNotice notice={closedNotice} />}
      {existingToken ? <div className="border border-[var(--h-line-strong)] bg-card p-5"><p className="font-display text-xl font-bold">You’re registered</p><a href={ticketHref(existingToken)} className={`${action} inline-flex items-center justify-center`}>View your ticket</a></div>
        : canRegister ? <>
          {pass.render(hosted, startRegistration)}
          {state.step !== "idle" && state.step !== "details" && <button type="button" onClick={startRegistration} className={action} disabled={state.busy}>{state.step === "confirming" ? "Continue payment confirmation" : state.busy ? "Opening payment…" : "Continue payment"}</button>}
        </> : !closedNotice && <div className="border border-[var(--h-line-strong)] bg-card p-5"><p className="font-display text-2xl font-black">{seat.label}</p><p className="mt-2 text-sm text-muted-foreground">{state.step === "sold_out" ? "Every seat is taken. Turn on alerts below to hear about the next session." : "Registration isn't open right now."}</p></div>}
    </section>
    <EventFlowDialog open={open} title={state.step === "paying" ? "Complete your booking" : state.step === "confirming" ? "Confirming your payment" : `Get your ${pass.name}`} onClose={closeDialog}>
      {open && state.step === "details" && <AttendeeForm key={formVersion} saved={forceOtp ? null : profile} initialDetails={state.details} price={price} paymentBlocked={quoting||couponUnapplied} paymentOptions={hosted.hasCoupons?(busy)=><EventCoupon input={couponInput} quote={priceQuote} error={couponError} busy={quoting} disabled={busy||state.busy||quoting} onInput={editCoupon} onApply={()=>void applyCoupon()} onRemove={()=>editCoupon('')} />:undefined} eventTitle={event.title} termsHref={`${apiKind === 'mock' && previewRoutes ? previewRoutes.event : eventPath(event)}#terms`} auth={apiKind === "mock" ? mockAttendeeAuth : undefined} error={state.message} onStage={stage => { if (apiKind === 'http') trackHostedStage(stage, { eventId: event.id, amountPaise: hosted.pricePaise }); }} onReady={ready} />}
      {state.step === "paying" && <><p className="text-sm leading-relaxed">Your {pass.name} is {price}. Finish payment to confirm your place.</p>{state.message && <p role="alert" className="mt-3 text-sm text-[var(--h-maroon)]">{state.message}</p>}<button type="button" className={action} disabled={state.busy} onClick={() => { if (state.registration) void pay(state.registration); }}>{state.busy ? "Opening payment…" : `Pay ${price} with Razorpay`}</button><p className="mt-3 text-xs text-muted-foreground">UPI, cards and other methods supported by Razorpay.</p>{hosted.hasCoupons&&<button type="button" disabled={state.busy} onClick={()=>dispatch({type:"restart_details"})} className="mt-3 min-h-11 text-sm underline underline-offset-4">Change coupon or details</button>}</>}
      {state.step === "confirming" && <div role="status"><p className="text-sm leading-relaxed">{state.message ?? "Verifying your payment. Your ticket will open on its own page once confirmed."}</p>{state.message && <button type="button" className={action} disabled={state.busy} onClick={() => { if (state.registration && paymentRef.current) void confirmPaymentWith(state.registration.registrationToken, paymentRef.current, state.registration.amount); }}>{state.busy ? "Retrying…" : "Retry confirmation — do not pay again"}</button>}</div>}
      {state.step === "sold_out" && <p>Sorry, the remaining seats were just taken. You haven&apos;t been charged.</p>}
    </EventFlowDialog>
    {apiKind === 'mock' && previewRoutes && <BookingSimulation open={previewPaymentOpen} title={event.title} price={price} onSuccess={() => finishPreviewPayment('success')} onCancel={() => finishPreviewPayment('cancel')} />}
    <RegisterBar anchorId={anchorId} priceLabel={price} note={pass.barNote} cta={pass.barCta} hidden={checkingTicket || open || state.busy || !canRegister || Boolean(existingToken)} />
  </>;
}
