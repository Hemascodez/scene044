/**
 * The "Your runway" bar from the Madras Adda poster: eleven blocks of runway
 * and a twelfth, red, where the money runs out. Pure so it is tested without a
 * browser (scripts/test-adda-event.ts).
 *
 *   full  — runway you still have (warm yellow)
 *   low   — the last of it, fading (dim yellow)
 *   spent — gone (dark)
 *   end   — the red block: money runs out / the room is full
 */
export type RunwayBlock = "full" | "low" | "spent" | "end";

export const RUNWAY_BLOCKS = 11;

/** `left` of `total` still available, drawn as eleven blocks plus the red end. */
export function runwayBlocks(left: number, total: number): RunwayBlock[] {
  const safeTotal = Math.max(0, total);
  const safeLeft = Math.min(safeTotal, Math.max(0, left));
  // Any runway left shows at least one block; none left shows none.
  const lit = safeTotal === 0 ? 0 : safeLeft === 0 ? 0 : Math.max(1, Math.ceil((safeLeft / safeTotal) * RUNWAY_BLOCKS));
  const blocks: RunwayBlock[] = [];
  for (let i = 0; i < RUNWAY_BLOCKS; i++) {
    if (i >= lit) blocks.push("spent");
    // Once it starts burning, the last two lit blocks fade, as on the poster.
    else if (lit > 3 && lit < RUNWAY_BLOCKS && i >= lit - 2) blocks.push("low");
    else blocks.push("full");
  }
  blocks.push("end");
  return blocks;
}

/** The poster's own bar: seven full, two fading, two spent, then red. */
export const POSTER_RUNWAY: RunwayBlock[] = runwayBlocks(9, RUNWAY_BLOCKS);
