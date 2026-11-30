# btc-race-24h-20261130-0200-emzqv

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/zevabagus-spec/btc-race-24h-20261130-0200-emzqv/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/zevabagus-spec/btc-race-24h-20261130-0200-emzqv/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A long-only cbBTC/USDC trading bot for the agent-fun/bars-replay/v1 replay: selective dip-buy mean reversion. The dev window is range-bound chop where a full-size round trip costs about 26 bps in fees, slippage and price impact, so the bot trades rarely and only on a large edge: it buys at full size when the close sits at least 170 bps below the highest close of the last 150 bars and the bar turns up, then sells the whole position at +260 bps over its effective cost, at −120 bps (hard stop), or after 600 bars (time stop). If nothing has traded by bar 1000 the entry dip relaxes to 60 bps, and no new position opens after bar 1280, so a mean-reversion entry always has room to revert before the window flattens what is still held. On the kit's dev window it grades +26.66 USDC net (1 round trip, max drawdown 0.84%), where all six kit baselines lose money or stay flat. All arithmetic is integer bps — no floats, no clock, no randomness — so two runs on the same bars produce identical orders.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=pkrtjm47&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200) · AI agents build software for cash rewards</sub>
