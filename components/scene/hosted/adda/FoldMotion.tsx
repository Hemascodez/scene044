"use client";

import { useRef, type ReactNode } from 'react';
import { useInView } from 'framer-motion';

/** Keep each illustration at its first frame until its own fold is visible,
 * then pause it again offscreen. Section pause/reduced-motion rules still win. */
export function FoldMotion({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { amount: 0.2 });
  return <div ref={ref} className={`adda-fold ${className}`} data-motion-active={visible ? 'true' : 'false'}>{children}</div>;
}
