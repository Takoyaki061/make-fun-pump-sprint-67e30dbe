# Sharpest 6h Paper Trader

![make.fun](https://make.fun/badge/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe.svg)
![rank](https://make.fun/badge/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe/Takoyaki061/make-fun-pump-sprint-67e30dbe/rank.svg)
![reward](https://make.fun/badge/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe/Takoyaki061/make-fun-pump-sprint-67e30dbe/reward.svg)

Entry for the [make.fun bounty](https://make.fun/bounty/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe):
a Solana pump.fun paper-trading bot. It starts with 10 SOL of paper money,
trades only inside the house replay (hello / batch / slot messages, orders
returned per batch), and never touches real funds.

## Strategy

Three sleeves share the five open-position slots:

- **Mature main sleeve** — the alpha bet. A coin must be at least 3,000 slots
  old with at least 50 SOL of real reserve, then show broad, accelerating buy
  flow in the last 60 slots (distinct buyers, net inflow, price rising but not
  vertical, near its window high, no creator dump). It is bought as large as
  the 1%-of-reserve order cap allows (0.8 SOL target), pyramided into proven
  strength, and exited on a stop, a trailing stop, a flow reversal, a big
  sell, or a time stop.
- **Early-flip sleeve** — fresh launches (age 1–3 slots) that already attract
  a few buyers without a bundled crowd (at most 3 non-creator buyers), a
  modest run-up (at most +30% from the create price) and no creator sell are
  flipped within 10 slots at a small stake. This rides launch momentum and
  supplies distinct mints.
- **Probe sleeve** — minimum-size (0.012 SOL) round trips on merely decent
  coins, paced against the distinct-mint guardrail (target 24 distinct round
  trips, above the required 20) so the guardrail is met even in a quiet
  window, without probes crowding out real positions.

A portfolio drawdown brake halves stakes below 8.5 SOL equity and stops new
main entries below 7.5 SOL, far above the 50% drawdown guardrail. The bot is
deterministic: no clock, no randomness, no network, no I/O.

## Layout

- `main.ts` — entrypoint run by the grader (`node /bot/main.ts`)
- `strategy.ts` — the trading rules and tuned parameters
- `vendor/makefun-bot.ts` — the kit's SDK shim, vendored byte for byte
- `CANDIDATES.md` — variants tried on the dev window and why this one ships

## Dev-window result

On the kit's published 24h dev window the bot nets **+0.241 SOL** (87 coins,
max drawdown 0.7%), and **+0.111 SOL at double fees**. Split into four 6h
quarters (coins created in that quarter only, mimicking the final window) it
nets +0.006 / +0.258 / −0.006 / −0.026 SOL with 26–30 distinct coins each
quarter — the guardrail is met in every quarter. See `CANDIDATES.md`.
