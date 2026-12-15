---
name: check-stablecoin-vault-risk
description: >-
  Check stablecoins, real-world-asset (RWA) and other pegged tokens, and ERC-4626 DeFi
  vaults with Webacy: depeg risk, A+ to F letter grades, reserve attestations, vault
  risk and rankings. Use when the user asks whether a stablecoin could lose its peg,
  how safe a vault is, or wants to compare or list stablecoins, RWAs or vaults by risk.
---

# Check a stablecoin, RWA or vault

Pick the tool by what the user asks:

| The user wants | Tool |
| --- | --- |
| One stablecoin, RWA or pegged token | `get_rwa_token_risk` |
| To find, list or compare pegged tokens | `list_rwa_tokens` |
| One ERC-4626 vault | `get_vault_risk` |
| To find, list or rank vaults | `list_vaults` |

1. For one token or vault given by symbol or name, look it up with the matching list
   tool (`q`), then call the detail tool with the address and chain it returns. If
   several entries match, ask which one. To list, rank or compare, keep all the matches
   and apply the user's filters.
2. For the safest vaults, use `list_vaults` with `sort` set to `safest`. Pass amounts
   as plain numbers: a minimum TVL of USD 5,000 is `min_tvl: 5000`.
3. For a pegged token, report the letter grade, the depeg score and tier, the current
   deviation from the peg, and the main drivers. Mention the reserve attestation and
   its date when there is one.
4. For a vault, report the letter grade, risk tier, `listing_verdict`, any impairment
   or exit warning, and the TVL. Only call a vault lower risk when its verdict is
   `safe_to_list`, and never because its yield is high.
5. A null grade means unrated or unavailable. It is not a good or a bad grade. Say so
   when data is marked stale or incomplete.
6. Compare options by risk. Do not recommend a deposit or an allocation.
