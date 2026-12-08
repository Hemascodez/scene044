"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Extra theme class for one hosted event's design (e.g. `adda-theme`), added
 * next to `hosted-theme`. The sign-up dialog portals to <body>, outside the
 * page's themed tree, so it reads the class from here instead of the DOM.
 */
const HostedThemeClassContext = createContext("");

export function HostedThemeClass({ value, children }: { value: string; children: ReactNode }) {
  return <HostedThemeClassContext.Provider value={value}>{children}</HostedThemeClassContext.Provider>;
}

export function useHostedThemeClass(): string {
  return useContext(HostedThemeClassContext);
}
