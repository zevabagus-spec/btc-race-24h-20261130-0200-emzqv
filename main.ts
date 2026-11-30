// Dip-buy mean reversion for the cbBTC/USDC bars-replay race, long only.
//
// Idea: the dev window is range-bound chop (about +0.17% net over 1,440 one-minute
// bars, per-bar sigma only ~6.8 bps), and a full-size round trip costs ~26 bps in
// fees, slippage and price impact, so frequent trading and trend following bleed
// (every kit baseline fails the dev gate: ema-cross loses $86 over 58 trades).
// This bot trades rarely and only when the edge is much larger than the cost:
//
//   - Reference: the highest close of the last REF_BARS bars (the top of the
//     local range). A dip is how far the latest close sits below that reference.
//   - Entry: flat, the close is at least DIP_BPS below the reference, and the
//     current bar turns up (close above the previous close) — buy the dip after
//     it stops falling, not while it falls. Full size (100% of equity), because
//     a sub-size trade pays the same percentage costs for less absolute edge.
//   - Exit: the whole position once its value at the latest close reaches
//     TARGET_BPS over its effective cost (fees included), or STOP_BPS under it
//     (hard stop), or after TIME_STOP bars (time stop), whichever comes first.
//   - Fallback: if no buy has filled by bar FALLBACK_AT, the dip threshold
//     relaxes to FALLBACK_DIP_BPS so the bot still takes a trade rather than
//     finishing on exactly 0 (which fails the dev gate like never trading).
//
// State discipline: whether we hold is read from the account the harness sends
// with every batch, never from a private flag. A rejected sell leaves the
// position in the account, so the exit is simply sent again on the next bar
// while its reason holds; a rejected buy leaves no stale state, and the entry
// is re-decided from the fresh close. All arithmetic is integer (bigint) bps —
// no floats, no clock, no environment, no randomness — so two runs on the same
// bars produce byte-identical orders.

import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

/** Trailing bars in the reference-high window. */
const REF_BARS = 150;
/** Entry dip below the reference high, in bps. */
const DIP_BPS = 170;
/** Shallower dip that arms after FALLBACK_AT when nothing has traded yet. */
const FALLBACK_DIP_BPS = 60;
/** First bar at which the fallback dip applies. */
const FALLBACK_AT = 1000;
/** Profit target over effective entry cost, in bps. */
const TARGET_BPS = 260;
/** Hard stop under effective entry cost, in bps. */
const STOP_BPS = 120;
/** Longest hold, in bars, before the time stop sells. */
const TIME_STOP = 600;
/** No new entries are decided on or after this batch: a mean-reversion entry
 * needs room to revert before the window flattens what is still held. */
const LAST_ENTRY_SEQ = 1280;
/** Slippage cap on every order, measured from the latest close. */
const MAX_SLIPPAGE_BPS = 250;

const BPS = 10_000n;

/** Every close seen so far, oldest first (only the last REF_BARS are read). */
const closes: bigint[] = [];
/** The previous bar's close, for the turn-up test; null before the first bar. */
let prevClose: bigint | null = null;
/** Batch seq at which the current position was first seen in the account. */
let holdingSince: number | null = null;
/** How many of our buys have filled in this run. */
let filledBuys = 0;

await runBars({
  onBatch(state, batch) {
    // Fills of the orders decided on the previous batch arrive with this one.
    for (const fill of batch.fills) {
      if (fill.symbol === SYMBOL && fill.side === 'buy' && fill.status === 'filled') filledBuys++;
    }

    // Position state comes only from the account: a position that is not in
    // the account is not held, whatever we sent earlier.
    const held = state.positions.get(SYMBOL);
    if (held !== undefined) {
      if (holdingSince === null) holdingSince = batch.seq;
    } else {
      holdingSince = null;
    }

    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return []; // no bar this minute: nothing to decide on
    const close = BigInt(bar.c);
    closes.push(close);

    const orders: OrderInput[] = [];

    if (held !== undefined) {
      // Exit checks value the position at this close against its cost, fees
      // included, in integer bps: value / cost against (10000 +/- bps) / 10000.
      const value = state.value(SYMBOL, held.qty);
      const cost = held.cost;
      const profitHit = value * BPS >= cost * (BPS + BigInt(TARGET_BPS));
      const stopHit = value * BPS <= cost * (BPS - BigInt(STOP_BPS));
      const timeHit = holdingSince !== null && batch.seq - holdingSince >= TIME_STOP;
      if (profitHit || stopHit || timeHit) {
        orders.push({ side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    } else if (batch.seq < LAST_ENTRY_SEQ && closes.length >= REF_BARS) {
      // Entry: dip below the trailing reference high, on a bar that turns up.
      let ref = 0n;
      for (let i = closes.length - REF_BARS; i < closes.length; i++) {
        if (closes[i]! > ref) ref = closes[i]!;
      }
      const dipBps = ((ref - close) * BPS) / ref;
      const threshold = filledBuys === 0 && batch.seq >= FALLBACK_AT ? FALLBACK_DIP_BPS : DIP_BPS;
      const turnsUp = prevClose !== null && close > prevClose;
      if (dipBps >= BigInt(threshold) && turnsUp) {
        const room = state.weightRoom(SYMBOL);
        const notional = state.cash < room ? state.cash : room;
        if (notional >= BigInt(state.hello.fees.min_notional_quote_units)) {
          orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS });
        }
      }
    }

    prevClose = close;
    return orders;
  },
});
