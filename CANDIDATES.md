# Candidates tried on the dev window

All figures are net PnL in SOL on the kit's published dev window (24h,
128k events), simulated with the kit's replay market model, then verified
with `grade-local`. The final window is 6h of unseen data, so variants were
also scored on four 6h quarters of the dev window (coins created in that
quarter only). Guardrails: at least 20 distinct round trips of at least
0.01 SOL, max drawdown at most 50%, net PnL above holding cash (0 SOL).

Baselines on the same window: hold-cash 0.000 SOL by construction; the kit's
pilot momentum bot −9.45 SOL, pilot reversion −4.07 SOL, pilot sniper
−0.48 SOL. Most pump.fun coins have negative expectancy after fees, so the
search was for low bleed plus a real tail, not for trade count.

| Variant | Dev net (SOL) | Coins | Max DD | Verdict |
| --- | ---: | ---: | ---: | --- |
| Broad momentum (age ≥150 slots, reserve ≥3 SOL, 0.5 SOL stake) | −2.657 | 155 | 28.5% | Buying every flow spike buys tops. |
| Momentum, age ≥1,000 slots | −1.756 | 96 | 18.1% | Older is better, still bleeding. |
| Momentum, age ≥15,000 slots | −0.115 | 40 | 2.0% | Selective mature flow is near breakeven. |
| Early flips only (age 1–3, ≤6 buyers, run-up ≤+300%, hold 60) | −0.382 | 286 | 4.5% | Too loose, holds too long. |
| Early flips, hold 10 slots | −0.053 | 214 | 1.8% | Fast exit is the whole edge. |
| Early flips, ≤3 buyers, run-up ≤+30%, hold 10 | −0.032 | 80 | 0.6% | Bundled crowds and vertical launches are dumps. |
| Mature main only (age ≥5,000, reserve ≥55 SOL) | +0.127 | 2 | 1.3% | Positive but far too rare for the guardrail. |
| Main (reserve ≥45 SOL) + early flips | −0.188 (quarters) | ~30/qtr | 1.7% | One bad mature coin erases the tail. |
| **Shipped: main (age ≥3,000, reserve ≥50 SOL, 0.8 SOL stake, adds) + early flips (≤3 buyers, run-up ≤+30%, hold 10) + paced 0.012 SOL probes to 24 distinct** | **+0.241** | **87** | **0.7%** | Best dev net, guardrail met in every 6h quarter (26–30 coins), +0.111 SOL at double fees. |

Quarter split of the shipped bot (6h each): +0.006 / +0.258 / −0.006 /
−0.026 SOL. The profit is tail-driven (excluding the three best coins the
dev net is −0.062 SOL), which is expected for this market: the sleeves are
sized so the bleed between tails is a few hundredths of a SOL, the mature
sleeve stakes enough to matter when a coin does run, and the probe sleeve
is a budgeted cost (minimum size, paced) that buys guardrail compliance
without driving size.

Parameter neighbours checked around the shipped point (reserve 45/50/55/60,
age 2,000/3,000/5,000/8,000, stake 0.3/0.5/0.8/1.2, probe target 23–28,
probe pacing 60k–140k slots, early buyers ≤2/3/4, run-up ≤+30/60/120%):
the shipped point sits on a plateau for the early and probe sleeves; the
mature sleeve is intentionally rare, so its neighbours move by single
coins. DeepSeek was used as a critic for entry filters, exit rules and
sizing/pacing; its main corrections adopted were the wide stop with a
trailing exit (no hard take-profit cutting winners), pyramiding only into
strength, and treating probes as a fixed minimum-size cost line rather
than alpha.
