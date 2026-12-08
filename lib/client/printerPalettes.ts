/** Ticket-printer colours (components/scene/hosted/TicketPrinter.tsx), kept apart so tests can import them. */

// Colours as literals: SVG presentation attributes don't reliably resolve CSS
// variables. One palette per hosted-event design.
export interface PrinterPalette {
  ink: string;
  /** Machine body and the ticket's top band. */
  accent: string;
  paper: string;
  /** "You're going to" on the paper. */
  accentText: string;
  /** Text on the top band. */
  bandText: string;
  /** Status screen text and the working LED. */
  status: string;
  glow: string;
  mono: string;
}

export const PRINTER_PALETTES = {
  // Chapter Lounge poster theme (see `.hosted-theme` in app/globals.css): espresso, cinnamon, cream.
  poster: {
    ink: "#3b2516",
    accent: "#9a4f1f",
    paper: "#fcf6ef",
    accentText: "#9a4f1f",
    bandText: "#fcf6ef",
    status: "#e8b56f",
    glow: "rgba(217,164,92,.22)",
    mono: "'Space Mono', ui-monospace, SFMono-Regular, Consolas, monospace",
  },
  // Madras Adda (`.adda-theme`): the poster's black, warm yellow and curveball-card cream.
  adda: {
    ink: "#141414",
    accent: "#FAC775",
    paper: "#F6F1E7",
    accentText: "#B83533",
    bandText: "#141414",
    status: "#FAC775",
    glow: "rgba(250,199,117,.2)",
    mono: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Consolas, monospace",
  },
} as const satisfies Record<string, PrinterPalette>;

export type PrinterPaletteName = keyof typeof PRINTER_PALETTES;
