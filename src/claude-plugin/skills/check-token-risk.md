---
name: check-token-risk
description: >-
  Check a crypto token contract with Webacy: honeypot and scam flags, buy and sell
  taxes, ownership, liquidity, holder concentration, and sniper or bundled buying at
  launch. Use when the user asks whether a token or memecoin is safe, a honeypot or a
  rug pull, or who holds it. For stablecoins, RWAs, other pegged tokens and vaults,
  use check-stablecoin-vault-risk.
---

# Check a token

1. Get the token's contract address and chain. Symbols are not unique, so do not
   guess an address from a name: ask for it.
2. Call `get_token_risk` with `address` and `chain`. If the token is a stablecoin, RWA
   or other pegged asset, use `get_rwa_token_risk` instead.
3. For questions about holders, snipers or the launch, call `get_holder_analysis`.
   Always pass `chain`, because it defaults to Solana.
4. Answer in this order:
   - The risk score and level, in one sentence.
   - Honeypot result, taxes and ownership. When `honeypot_check` is `not_available`,
     say the check did not run. Never report that as "not a honeypot".
   - Liquidity and holder concentration, with the numbers.
   - Sniper and bundled-buyer figures, if you asked for them. A null metric is
     unknown, not zero.
5. Describe the risk. Do not tell the user to buy, sell or hold, and do not predict
   the price.
