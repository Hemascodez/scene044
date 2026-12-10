"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/work-sans";
import styles from "./FounderEventBanner.module.css";

export function FounderEventBanner({ href }: { href: string }) {
  const banner = useRef<HTMLElement>(null);
  const [entered, setEntered] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = banner.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) setEntered(true);
    }, { threshold: 0.15 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={banner}
      id="founder-money-game"
      aria-labelledby="founder-banner-title"
      className={styles.banner}
      data-entered={entered}
      data-visible={visible}
    >
      <div className={styles.frame}>
        <div className={styles.glow} aria-hidden="true" />
        <div className={styles.panel} aria-hidden="true">
          <div className={styles.dots} />
          <span className={styles.rupee}>₹</span>
          <div className={styles.glint} />
          <span className={`${styles.pill} ${styles.spend}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
            Spend
          </span>
          <span className={`${styles.pill} ${styles.sell}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
            Sell
          </span>
          <div className={styles.runway}>
            <span>Runway</span>
            <div>{Array.from({ length: 12 }, (_, index) => <span key={index} className={index < 5 ? styles.filled : undefined} />)}</div>
          </div>
        </div>

        <div className={styles.content}>
          <span className={styles.wordmark} aria-hidden="true">scene</span>
          <h2 id="founder-banner-title" className={styles.heading}>Founder, where’s your money really going?</h2>
          <p className={styles.description}>Put your spending and sales decisions to the test in a three-hour startup survival game at Madras Adda.</p>
          <div className={styles.action}>
            <Link href={href} className={styles.cta} prefetch={false}>
              Check the event <span className={styles.arrow} aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
