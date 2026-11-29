'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthModal from './AuthModal';
import { useVenueApp } from './VenueApp';
import { venueMarketplaceEnabled } from '@/lib/venueMarketplace';

export default function HostLoginPage() {
  const router = useRouter();
  const { profile } = useVenueApp();
  const [open, setOpen] = useState(false);
  const venuesEnabled = venueMarketplaceEnabled();
  const [scope,setScope]=useState<'venue'|'event'>(venuesEnabled ? 'venue' : 'event');
  return <main className="mx-auto max-w-xl px-5 py-16 text-ink">
    <h1 className="font-display text-3xl font-bold">Host sign-in</h1>
    <p className="mt-4 leading-7">Use your approved mobile number. We’ll verify it with a code on WhatsApp.</p>
    <p className="mt-3 leading-7 text-stone">{venuesEnabled ? 'Choose your venue or event in sign-in.' : 'Choose your event in sign-in.'} Ask your admin or SCENE curator to add your number first.</p>
    <button className="mt-6 border-2 border-ink bg-primary px-5 py-3 font-bold text-ink shadow-hard focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink" onClick={() => {setScope(!venuesEnabled || new URLSearchParams(window.location.search).get('next')==='/host/events'?'event':'venue');setOpen(true);}}>Sign in with WhatsApp</button>
    <Link className="mt-6 block underline" href={venuesEnabled ? '/venues' : '/'}>{venuesEnabled ? 'Back to venues' : 'Back to events'}</Link>
    <AuthModal open={open} saved={profile} initialRole="Host" initialHostScope={scope} onClose={() => setOpen(false)} onVerified={(p) => {
      setOpen(false);
      window.dispatchEvent(new Event('scene044:venue-auth-changed'));
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(p.hostEventId ? '/host/events' : p.role === 'Host' && next && /^\/host\?ref=SCN-[A-Z0-9]{6,8}$/.test(next)
        ? next : p.role === 'Host' ? '/host' : venuesEnabled ? '/venues' : '/');
      router.refresh();
    }} />
  </main>;
}
