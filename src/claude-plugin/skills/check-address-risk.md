---
name: check-address-risk
description: >-
  Check the risk of a crypto wallet or smart-contract address with Webacy: risk
  score, sanctions screening, issuer freezes, and exposure to mixers, hackers and
  drainers. Use when the user shares a blockchain address and asks whether it is
  safe, risky, sanctioned, a scam or trustworthy, or wants to screen a
  counterparty. For a token contract, use check-token-risk.
---

# Check an address

1. Get the full address and its chain. If the user gave no chain and the address
   format fits several (any `0x` address does), ask which one, or say which chain
   you assumed.
2. Call `get_address_risk` with `address` and `chain`.
3. If the result says the address is a stablecoin or other pegged token, call
   `get_rwa_token_risk` too. If it is another token contract, call `get_token_risk`
   for its honeypot, tax and ownership checks.
4. Answer in this order:
   - The risk score and level, in one sentence.
   - Sanctions and issuer freezes. When `sanctions_screening` is `not_available`,
     or a field is null, say the screening was inconclusive.
   - The main reasons, worst first. Keep the address's own flags apart from flags on
     its counterparties: dealing with a risky address is exposure, not identity.
   - What was not checked. `analyzed: false` means no data source knows the address,
     so a score of 0 is not a clean result.
