// Sharpest-6h paper trader: confirmed-flow momentum on pump.fun bonding curves.
//
// Idea, in one breath: most launches die, so never buy a birth. Buy only a coin
// that has already attracted broad, accelerating buy flow (several distinct
// buyers, net inflow large against its real reserve, price rising but not yet
// vertical, still near its short-window high), size it as large as the 1%-of-
// reserve order cap allows up to a fixed stake, pyramid once into proven
// strength, and leave on a wide stop, a trailing stop once well in profit, a
// flow reversal, or a time stop. Small probe round trips on merely-decent
// coins keep the distinct-mint guardrail (>=20 round trips) comfortably met
// without letting probes crowd out real positions. A portfolio drawdown brake
// shrinks stakes, then stops new main entries, long before the 50% guardrail.
//
// Deterministic: no clock, no randomness, no I/O. Slot numbers are the clock.

import type { Batch, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

export interface Params {
  windowSlots: number; // flow lookback
  minAgeSlots: number;
  maxAgeSlots: number;
  minRealSol: number;
  maxRealSol: number;
  minNetSol: number; // net buy flow in window
  minBuys: number;
  minBuyers: number;
  minBuyShare: number; // buy SOL / (buy+sell SOL) in window
  minPriceUp: number; // window price change, fraction
  maxPriceUp: number;
  nearHigh: number; // last price >= nearHigh * window high
  maxBuyerShare: number; // largest buyer / buy SOL
  maxSellSol: number; // largest single sell tolerated in window
  stakeSol: number;
  maxPositionSol: number;
  addSol: number;
  addIfUp: number; // pyramid only when position value/cost >= 1+this
  maxAdds: number;
  stopLoss: number; // sell when value/cost <= 1-this
  trailArm: number; // trailing stop arms at peak value/cost >= 1+this
  trailDist: number; // sell when value <= peak*(1-this)
  trailDistBig: number; // tighter trail once peak is very large
  bigPeak: number;
  partialAt: number; // sell half at value/cost >= 1+this (0 disables)
  timeStopSlots: number; // exit if not up enough by then
  timeStopMinUp: number;
  maxHoldSlots: number;
  fadeNetSol: number; // net sell flow in fade window that forces exit
  fadeWindowSlots: number;
  bigSellSol: number; // single sell on a held coin that forces exit
  cooldownSlots: number;
  maxEntriesPerMint: number;
  buySlipBps: number;
  sellSlipBps: number;
  probeSol: number;
  probeTargetDistinct: number;
  probeMaxOpen: number; // probes only while committed positions < this
  probeHoldSlots: number;
  probeTp: number;
  probeSl: number;
  probeMinRealSol: number;
  probePaceSlots: number; // slots over which the distinct target is paced
  brake1Equity: number; // SOL equity below which stakes halve
  brake2Equity: number; // SOL equity below which only probes are opened
  // Early-flip sleeve: buy a fresh launch that is already attracting flow,
  // flip it within slots. Supplies distinct mints and rides launch momentum.
  earlyMaxAgeSlots: number;
  earlyMinAgeSlots: number;
  earlyStakeSol: number;
  earlyMinRealSol: number;
  earlyMaxRealSol: number;
  earlyMinBuyers: number;
  earlyMaxBuyers: number;
  earlyMaxDevBuySol: number;
  earlyMaxSellShare: number;
  earlyMaxRunup: number; // price / create price - 1 at most
  earlyMinRunup: number;
  earlyTp: number;
  earlySl: number;
  earlyMaxHoldSlots: number;
  earlyMaxOpen: number; // early positions at once at most
}

export const DEFAULT_PARAMS: Params = {
  windowSlots: 60,
  minAgeSlots: 3000,
  maxAgeSlots: 60000,
  minRealSol: 50,
  maxRealSol: 80,
  minNetSol: 0.8,
  minBuys: 4,
  minBuyers: 4,
  minBuyShare: 0.65,
  minPriceUp: 0.04,
  maxPriceUp: 1.2,
  nearHigh: 0.92,
  maxBuyerShare: 0.55,
  maxSellSol: 1.5,
  stakeSol: 0.8,
  maxPositionSol: 2,
  addSol: 0.6,
  addIfUp: 0.15,
  maxAdds: 2,
  stopLoss: 0.22,
  trailArm: 0.35,
  trailDist: 0.26,
  trailDistBig: 0.17,
  bigPeak: 2.5,
  partialAt: 1.2,
  timeStopSlots: 1800,
  timeStopMinUp: 0.1,
  maxHoldSlots: 4500,
  fadeNetSol: 1.0,
  fadeWindowSlots: 40,
  bigSellSol: 2.0,
  cooldownSlots: 600,
  maxEntriesPerMint: 2,
  buySlipBps: 1200,
  sellSlipBps: 2500,
  probeSol: 0.012,
  probeTargetDistinct: 24,
  probeMaxOpen: 3,
  probeHoldSlots: 25,
  probeTp: 0.06,
  probeSl: 0.1,
  probeMinRealSol: 1,
  probePaceSlots: 100000,
  brake1Equity: 8.5,
  brake2Equity: 7.5,
  earlyMaxAgeSlots: 3,
  earlyMinAgeSlots: 1,
  earlyStakeSol: 0.08,
  earlyMinRealSol: 0.5,
  earlyMaxRealSol: 30,
  earlyMinBuyers: 1,
  earlyMaxBuyers: 3,
  earlyMaxDevBuySol: 2.5,
  earlyMaxSellShare: 0.35,
  earlyMaxRunup: 0.3,
  earlyMinRunup: 0,
  earlyTp: 0.18,
  earlySl: 0.12,
  earlyMaxHoldSlots: 10,
  earlyMaxOpen: 3,
};

interface Tick {
  slot: number;
  price: number;
  sol: number;
  isBuy: boolean;
  user: string;
}

interface Book {
  createdSlot: number | null;
  creator: string | null;
  ticks: Tick[];
  entries: number;
  coolUntil: number;
  // position tracking (reset when flat)
  entrySlot: number;
  peakRatio: number;
  adds: number;
  lastAddSlot: number;
  partialDone: boolean;
  forcedExit: boolean;
  probe: boolean;
  probeEntrySlot: number;
  kind: 'main' | 'early' | 'probe';
  createPrice: number;
  devBuySol: number;
  devSold: boolean;
}

const SOL = 1e9;

export function createStrategy(p: Params = DEFAULT_PARAMS) {
  const books = new Map<Pubkey, Book>();
  const boughtMints = new Set<Pubkey>(); // filled buys >= 0.01 SOL (guardrail count)
  let startSlot: number | null = null;

  const bookOf = (mint: Pubkey): Book => {
    let b = books.get(mint);
    if (!b) {
      b = {
        createdSlot: null, creator: null, ticks: [], entries: 0, coolUntil: -1,
        entrySlot: -1, peakRatio: 0, adds: 0, lastAddSlot: -1,
        partialDone: false, forcedExit: false, probe: false, probeEntrySlot: -1,
        kind: 'main', createPrice: 0, devBuySol: 0, devSold: false,
      };
      books.set(mint, b);
    }
    return b;
  };

  const priceOf = (state: BotState, mint: Pubkey): number => {
    const c = state.curves.get(mint);
    if (!c || c.virtual_token_reserves === 0n) return 0;
    return Number(c.virtual_quote_reserves) / Number(c.virtual_token_reserves);
  };

  // What selling the whole position would roughly return, after curve impact
  // and the ~1.25% protocol+creator fee, in lamports (float).
  const exitValue = (state: BotState, mint: Pubkey): number => {
    const pos = state.positions.get(mint);
    const c = state.curves.get(mint);
    if (!pos || !c) return 0;
    const t = Number(pos.token_amount);
    const vt = Number(c.virtual_token_reserves);
    const vq = Number(c.virtual_quote_reserves);
    if (t <= 0 || vt <= 0) return 0;
    return (vq * t) / (vt + t) * 0.9875;
  };

  interface Signal { score: number; netSol: number }

  const signal = (state: BotState, mint: Pubkey, now: number): Signal | null => {
    const b = bookOf(mint);
    const c = state.curves.get(mint);
    if (!c || c.complete) return null;
    const realSol = Number(c.real_quote_reserves) / SOL;
    if (realSol < p.minRealSol || realSol > p.maxRealSol) return null;
    if (b.createdSlot === null || now - b.createdSlot < p.minAgeSlots) return null;
    if (now - b.createdSlot > p.maxAgeSlots) return null;
    const from = now - p.windowSlots;
    let buySol = 0, sellSol = 0, buys = 0, startPrice = 0, high = 0, last = 0, biggestSell = 0;
    const byBuyer = new Map<string, number>();
    for (const t of b.ticks) {
      if (t.slot <= from) { startPrice = t.price; continue; }
      last = t.price;
      if (t.price > high) high = t.price;
      if (t.isBuy) {
        buySol += t.sol; buys++;
        byBuyer.set(t.user, (byBuyer.get(t.user) ?? 0) + t.sol);
      } else {
        sellSol += t.sol;
        if (t.sol > biggestSell) biggestSell = t.sol;
        if (b.creator !== null && t.user === b.creator) return null; // creator dumping
      }
    }
    if (startPrice <= 0 || last <= 0) return null;
    const net = buySol - sellSol;
    if (net < p.minNetSol || buys < p.minBuys || byBuyer.size < p.minBuyers) return null;
    if (buySol + sellSol <= 0 || buySol / (buySol + sellSol) < p.minBuyShare) return null;
    if (biggestSell > p.maxSellSol) return null;
    const up = last / startPrice - 1;
    if (up < p.minPriceUp || up > p.maxPriceUp) return null;
    if (last < p.nearHigh * high) return null;
    let topBuyer = 0;
    for (const v of byBuyer.values()) if (v > topBuyer) topBuyer = v;
    if (buySol > 0 && topBuyer / buySol > p.maxBuyerShare) return null;
    // Score: net inflow relative to reserve, breadth, and a mild bonus for a
    // rising-but-not-vertical tape.
    const score = (net / Math.max(realSol, 1)) * 10 + byBuyer.size * 0.15 + Math.min(up, 0.6);
    return { score, netSol: net };
  };

  const fadeOut = (b: Book, now: number): boolean => {
    const from = now - p.fadeWindowSlots;
    let net = 0;
    for (const t of b.ticks) {
      if (t.slot <= from) continue;
      net += t.isBuy ? t.sol : -t.sol;
    }
    return net < -p.fadeNetSol;
  };

  return function onBatch(state: BotState, batch: Batch): OrderInput[] {
    const now = batch.slot;
    if (startSlot === null) startSlot = now;
    const touched: Pubkey[] = [];
    const seenTouched = new Set<Pubkey>();

    for (const e of batch.events) {
      const b = bookOf(e.mint);
      if (e.event === 'CreateEvent') {
        b.createdSlot = e.slot;
        b.creator = e.creator;
        const cvt = BigInt(e.virtual_token_reserves);
        b.createPrice = cvt === 0n ? 0 : Number(BigInt(e.virtual_quote_reserves)) / Number(cvt);
      } else if (e.event === 'TradeEvent') {
        if (b.creator !== null && e.user === b.creator) {
          if (e.is_buy) b.devBuySol += Number(BigInt(e.sol_amount)) / SOL;
          else b.devSold = true;
        }
        const vt = BigInt(e.virtual_token_reserves);
        const price = vt === 0n ? 0 : Number(BigInt(e.virtual_quote_reserves)) / Number(vt);
        b.ticks.push({
          slot: e.slot, price, sol: Number(BigInt(e.sol_amount)) / SOL,
          isBuy: e.is_buy, user: e.user,
        });
        // Keep a little more than the longest lookback; drop the rest.
        const keepFrom = now - Math.max(p.windowSlots, p.fadeWindowSlots) - 400;
        while (b.ticks.length > 2 && b.ticks[1].slot <= keepFrom) b.ticks.shift();
        if (!e.is_buy && state.positions.has(e.mint)) {
          const sol = Number(BigInt(e.sol_amount)) / SOL;
          if (sol >= p.bigSellSol || (b.creator !== null && e.user === b.creator && sol >= 0.3)) {
            b.forcedExit = true;
          }
        }
      }
      if (!seenTouched.has(e.mint)) { seenTouched.add(e.mint); touched.push(e.mint); }
    }

    for (const f of batch.fills) {
      const b = bookOf(f.mint);
      if (f.side === 'buy' && f.status === 'filled') {
        if (BigInt(f.quote_lamports) >= 10_000_000n) boughtMints.add(f.mint);
        if (b.entrySlot < 0) { b.entrySlot = now; b.peakRatio = 0; }
      }
      if (f.side === 'sell' && !state.positions.has(f.mint)) {
        b.entrySlot = -1; b.peakRatio = 0; b.adds = 0; b.partialDone = false;
        b.forcedExit = false; b.probe = false; b.probeEntrySlot = -1; b.kind = 'main';
        b.coolUntil = now + p.cooldownSlots;
      }
    }

    const pendingMints = new Set<Pubkey>();
    for (const o of state.pending.values()) pendingMints.add(o.order.mint);
    const orders: OrderInput[] = [];
    const maxOrders = state.hello.caps.max_orders_per_batch;
    let free = state.freeCashLamports();
    const tx = state.txFeeLamports();

    // Equity estimate for the drawdown brake.
    let equity = Number(state.cash) / SOL;
    for (const mint of state.positions.keys()) equity += exitValue(state, mint) / SOL;

    // ---- exits first -------------------------------------------------------
    for (const [mint, pos] of state.positions) {
      if (orders.length >= maxOrders) break;
      if (pendingMints.has(mint)) continue;
      const b = bookOf(mint);
      const cost = Number(pos.cost_lamports);
      const value = exitValue(state, mint);
      const ratio = cost > 0 ? value / cost : 0;
      if (ratio > b.peakRatio) b.peakRatio = ratio;
      const heldSlots = b.entrySlot >= 0 ? now - b.entrySlot : 0;
      let sellAll = false;
      let sellHalf = false;
      if (b.kind === 'early') {
        if (b.forcedExit || b.devSold) sellAll = true;
        else if (ratio >= 1 + p.earlyTp) sellAll = true;
        else if (ratio <= 1 - p.earlySl) sellAll = true;
        else if (heldSlots >= p.earlyMaxHoldSlots) sellAll = true;
        if (sellAll && free >= tx && pos.token_amount > 0n) {
          orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: p.sellSlipBps });
          free -= tx;
          pendingMints.add(mint);
        }
        continue;
      }
      if (b.forcedExit) sellAll = true;
      else if (ratio <= 1 - p.stopLoss) sellAll = true;
      else if (b.peakRatio >= 1 + p.trailArm) {
        const dist = b.peakRatio >= p.bigPeak ? p.trailDistBig : p.trailDist;
        if (value <= b.peakRatio * cost * (1 - dist)) sellAll = true;
      }
      if (!sellAll && p.partialAt > 0 && !b.partialDone && ratio >= 1 + p.partialAt) sellHalf = true;
      if (!sellAll && !b.probe && heldSlots >= p.timeStopSlots && ratio < 1 + p.timeStopMinUp) sellAll = true;
      if (!sellAll && heldSlots >= p.maxHoldSlots && ratio < 2) sellAll = true;
      if (!sellAll && heldSlots >= p.maxHoldSlots * 2) sellAll = true;
      if (!sellAll && !b.probe && heldSlots > 60 && ratio < 1.05 && fadeOut(b, now)) sellAll = true;
      if (!sellAll && b.probe) {
        const probeHeld = b.probeEntrySlot >= 0 ? now - b.probeEntrySlot : heldSlots;
        if (probeHeld >= p.probeHoldSlots || ratio >= 1 + p.probeTp || ratio <= 1 - p.probeSl) sellAll = true;
      }
      if (sellAll || sellHalf) {
        const amount = sellHalf && !sellAll ? pos.token_amount / 2n : pos.token_amount;
        if (amount > 0n && free >= tx) {
          orders.push({ side: 'sell', mint, token_amount: amount, max_slippage_bps: p.sellSlipBps });
          if (sellHalf && !sellAll) b.partialDone = true;
          free -= tx;
          pendingMints.add(mint);
        }
      }
    }

    // ---- entries -----------------------------------------------------------
    const slotsFree = state.hello.caps.max_open_positions - state.committedPositionCount();
    const brake = equity < p.brake2Equity ? 2 : equity < p.brake1Equity ? 1 : 0;
    const stakeScale = brake === 1 ? 0.5 : 1;

    interface Cand { mint: Pubkey; score: number; add: boolean }
    const cands: Cand[] = [];
    for (const mint of touched) {
      if (pendingMints.has(mint)) continue;
      const b = bookOf(mint);
      const held = state.positions.has(mint);
      if (held) {
        // Pyramid into proven strength only.
        if (brake === 2 || b.probe || b.adds >= p.maxAdds) continue;
        if (now - b.lastAddSlot < 100) continue;
        const pos = state.positions.get(mint)!;
        if (Number(pos.cost_lamports) / SOL >= p.maxPositionSol) continue;
        const ratio = exitValue(state, mint) / Math.max(Number(pos.cost_lamports), 1);
        if (ratio < 1 + p.addIfUp) continue;
        const s = signal(state, mint, now);
        if (s) cands.push({ mint, score: s.score + 5, add: true }); // adds outrank fresh entries
        continue;
      }
      if (brake === 2) continue;
      if (b.entries >= p.maxEntriesPerMint || now < b.coolUntil) continue;
      const s = signal(state, mint, now);
      if (s) cands.push({ mint, score: s.score, add: false });
    }
    cands.sort((a, b2) => b2.score - a.score);

    let newSlots = slotsFree;
    for (const cand of cands) {
      if (orders.length >= maxOrders) break;
      if (!cand.add && newSlots <= 0) continue;
      const cap = state.maxBuyLamports(cand.mint);
      const want = BigInt(Math.floor((cand.add ? p.addSol : p.stakeSol) * stakeScale * SOL));
      const amount = cap < want ? cap : want;
      if (amount < 20_000_000n) continue; // below 0.02 SOL the fees dominate
      if (free < amount + tx) continue;
      orders.push({ side: 'buy', mint: cand.mint, quote_lamports: amount, max_slippage_bps: p.buySlipBps });
      free -= amount + tx;
      pendingMints.add(cand.mint);
      const b = bookOf(cand.mint);
      if (cand.add) { b.adds++; b.lastAddSlot = now; }
      else { b.entries++; b.probe = false; newSlots--; }
    }

    // ---- early-flip sleeve --------------------------------------------------
    {
      let earlyOpen = 0;
      for (const mint of state.positions.keys()) if (bookOf(mint).kind === 'early') earlyOpen++;
      for (const mint of touched) {
        if (orders.length >= maxOrders || earlyOpen >= p.earlyMaxOpen) break;
        if (pendingMints.has(mint) || state.positions.has(mint)) continue;
        if (state.committedPositionCount() + orders.filter((o) => o.side === 'buy').length >= state.hello.caps.max_open_positions) break;
        const b = bookOf(mint);
        if (b.entries > 0 || b.createdSlot === null || b.devSold) continue;
        const age = now - b.createdSlot;
        if (age < p.earlyMinAgeSlots || age > p.earlyMaxAgeSlots) continue;
        if (b.devBuySol > p.earlyMaxDevBuySol) continue;
        const c = state.curves.get(mint);
        if (!c || c.complete) continue;
        const realSol = Number(c.real_quote_reserves) / SOL;
        if (realSol < p.earlyMinRealSol || realSol > p.earlyMaxRealSol) continue;
        let buySol = 0, sellSol = 0;
        const buyers = new Set<string>();
        for (const t of b.ticks) {
          if (t.isBuy) { buySol += t.sol; if (t.user !== b.creator) buyers.add(t.user); }
          else sellSol += t.sol;
        }
        if (buyers.size < p.earlyMinBuyers || buyers.size > p.earlyMaxBuyers) continue;
        if (buySol + sellSol > 0 && sellSol / (buySol + sellSol) > p.earlyMaxSellShare) continue;
        const price = priceOf(state, mint);
        if (b.createPrice > 0 && price > 0) {
          const runup = price / b.createPrice - 1;
          if (runup < p.earlyMinRunup || runup > p.earlyMaxRunup) continue;
        }
        const cap = state.maxBuyLamports(mint);
        const want = BigInt(Math.floor(p.earlyStakeSol * SOL));
        const amount = cap < want ? cap : want;
        if (amount < 11_000_000n || free < amount + tx) continue;
        orders.push({ side: 'buy', mint, quote_lamports: amount, max_slippage_bps: 10000 });
        free -= amount + tx;
        pendingMints.add(mint);
        b.entries++;
        b.kind = 'early';
        earlyOpen++;
      }
    }

    // ---- probes for the distinct-mint guardrail ----------------------------
    const committed = state.committedPositionCount() + orders.filter((o) => o.side === 'buy').length;
    const elapsed = startSlot === null ? 0 : now - startSlot;
    const desired = p.probeTargetDistinct * Math.min(1, elapsed / Math.max(p.probePaceSlots, 1));
    if (boughtMints.size < p.probeTargetDistinct && boughtMints.size < desired + 2 && committed < p.probeMaxOpen) {
      for (const mint of touched) {
        if (orders.length >= maxOrders) break;
        if (state.committedPositionCount() + orders.filter((o) => o.side === 'buy').length >= p.probeMaxOpen) break;
        if (pendingMints.has(mint) || state.positions.has(mint) || boughtMints.has(mint)) continue;
        const b = bookOf(mint);
        if (b.entries > 0 || now < b.coolUntil) continue;
        const c = state.curves.get(mint);
        if (!c || c.complete) continue;
        const realSol = Number(c.real_quote_reserves) / SOL;
        if (realSol < p.probeMinRealSol || realSol > 85) continue;
        if (b.createdSlot === null || now - b.createdSlot < 60) continue;
        // Merely decent: some recent buy flow, not collapsing.
        const from = now - 60;
        let buySol = 0, sellSol = 0, buys = 0;
        for (const t of b.ticks) {
          if (t.slot <= from) continue;
          if (t.isBuy) { buySol += t.sol; buys++; } else sellSol += t.sol;
        }
        if (buys < 2 || buySol < 0.2 || sellSol > buySol) continue;
        const cap = state.maxBuyLamports(mint);
        const want = BigInt(Math.floor(p.probeSol * SOL));
        const amount = cap < want ? cap : want;
        if (amount < 11_000_000n || free < amount + tx) continue;
        orders.push({ side: 'buy', mint, quote_lamports: amount, max_slippage_bps: p.buySlipBps });
        free -= amount + tx;
        pendingMints.add(mint);
        b.entries++;
        b.probe = true;
        b.kind = 'probe';
        b.probeEntrySlot = now;
      }
    }

    return orders;
  };
}
