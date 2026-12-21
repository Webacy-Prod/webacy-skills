---
name: webacy-x402
description: >-
  Call the Webacy onchain risk API pay-per-request via x402 - USDC on Base, no
  API key. Use whenever an agent has a Base wallet with USDC and needs wallet,
  token, contract, or DeFi vault risk data (sanctions exposure, holder
  analysis, RWA/stablecoin depeg risk) without provisioning an API key.
---

# Webacy REST API via x402

Webacy's REST API (`https://api.webacy.com`) supports **x402**: pay-per-request
access in USDC on Base, with no API key. Use this when an agent holds a Base wallet
with USDC and wants ad hoc access to Webacy's onchain risk data without provisioning
or storing an API key. If the agent has (or can get) an API key instead, prefer the
`webacy` MCP skill.

Signing is done by a Base wallet or an x402 client library (e.g. `x402-fetch`,
`x402-axios`) — this skill documents the flow, it does not sign payments itself.

## The flow

1. **Request** one of the endpoints below with no `x-api-key` header. The response is
   **HTTP 402** with a base64-encoded `PAYMENT-REQUIRED` header.
2. **Decode** that header to JSON and read `accepts[0]`: `scheme` (`exact`), `network`
   (`eip155:8453`, Base mainnet), `amount` (USDC, 6-decimal base units), `asset` (the
   USDC contract address on Base), `payTo` (the deposit address), and
   `maxTimeoutSeconds`. Some endpoints additionally include an `extensions.bazaar`
   block with the endpoint's input/output JSON schema and a `routeTemplate`, for
   generic x402 clients that discover endpoints rather than reading this table — it
   is not present on every response (e.g. `/addresses/{address}` has it,
   `/transactions/{txHash}` does not, as of this writing), so check for it rather
   than assuming it.
3. **Pay** `amount` of `asset` to `payTo` on Base.
4. **Retry** the identical request with a `PAYMENT-SIGNATURE` header carrying the
   signed payment proof. The response unlocks the resource and returns an
   `x-credit-token` header plus `x-credit-balance-cu` (Compute Units remaining).
5. **Reuse the credit token**: send it back as an `x-credit-token` header on later
   requests to spend the prepaid balance instead of paying again, until
   `x-credit-balance-cu` reaches zero.

## Headers

| Header | Direction | Purpose |
| --- | --- | --- |
| `PAYMENT-REQUIRED` | Response (402) | Base64-encoded JSON payment challenge: the `accepts` array and, on some endpoints, a `bazaar` schema/route info block. |
| `PAYMENT-SIGNATURE` | Request | Signed proof of on-chain payment, sent on retry. |
| `x-credit-token` | Both | Bearer token for a prepaid CU balance; send it back to spend the balance instead of paying again. |
| `x-credit-balance-cu` | Response | Compute Units remaining on the token after the call. |

## Pricing

x402 charges the same base per-endpoint Compute Unit (CU) cost as API-key access,
with a **$0.50 minimum per payment**. If a payment covers more CUs than the request
needs, the surplus becomes prepaid balance on the returned `x-credit-token` — reuse it
on later calls instead of paying again.

## Supported chains

Base (`eip155:8453`) with USDC only, today. Additional chains are planned.

## Endpoints

The OpenAPI spec declares these endpoints as x402-payable (a `402` response
referencing `X402PaymentRequired`), all relative to `https://api.webacy.com`. **The
spec can be ahead of the live gateway**, so at every generation this skill re-probes
each declared endpoint (an unauthenticated request against production) and splits
the list below by what was actually observed, not just what the spec claims.

### Live now

Verified to return `402 Payment Required` at last generation — use these with the
flow above.

<!-- ENDPOINTS:START -->
<!-- Auto-generated from docs.webacy.com/openapi.json. Do not edit by hand. -->
| Method | Path | Description |
| --- | --- | --- |
| GET | `/rwa` | List pegged tokens with depeg risk data and aggregates |
| GET | `/rwa/{address}` | Get detailed depeg risk data for a specific pegged token |
| GET | `/rwa/hci` | List Holder Concentration Index |
| GET | `/rwa/supply` | List pegged-token supply flows (mint/burn velocity) |
| GET | `/rwa/supply/{symbol}` | Get supply-flow detail for a single token by symbol |
| GET | `/tokens/pools/trending` | Get Trending Pools with Risk Analysis |
| GET | `/tokens/trending` | Get Trending Cryptocurrencies with Risk Analysis |
| GET | `/transactions/{txHash}` | Risk Details for a Transaction |
| GET | `/v3/rwa/{address}` | Get v3 RWA / stablecoin risk detail (Webacy-native) |
| GET | `/v3/rwa/grades` | List v3 RWA / stablecoin grades |
| GET | `/v3/stablecoins` | List stablecoins with depeg data and the v3 composite grade |
| GET | `/v3/stablecoins/{address}` | Get v3 stablecoin risk detail (Webacy-native) |
| GET | `/v3/stablecoins/grades` | List v3 stablecoin grades |
| GET | `/v3/vaults/{address}` | Get v3 vault risk detail (Webacy-native) |
| GET | `/vaults` | List ERC-4626 Vaults with Risk Scores |
<!-- ENDPOINTS:END -->

### Spec-declared, not yet live

The spec declares these as x402-payable, but the last probe got a different status:
`401` means the gateway hasn't enabled x402 there yet (use an API key — the `webacy`
MCP skill — for these in the meantime); `403` means the endpoint is explicitly
excluded from keyless x402; `unverified` means the probe itself failed to get a clear
answer (network hiccup, unexpected status) — don't read anything into it either way.

<!-- PENDING_ENDPOINTS:START -->
<!-- Auto-generated from docs.webacy.com/openapi.json. Do not edit by hand. -->
| Method | Path | Status | Description |
| --- | --- | --- | --- |
| GET | `/addresses/{address}` | unverified (probe failed or returned an unexpected status) | Threat Considerations for an Address |
| GET | `/addresses/{address}/approvals` | unverified (probe failed or returned an unexpected status) | Approvals with threat risks |
| GET | `/addresses/{address}/poisoning` | unverified (probe failed or returned an unexpected status) | Detect address poisoning for a specific wallet address |
| GET | `/addresses/sanctioned/{walletAddress}` | unverified (probe failed or returned an unexpected status) | Check if Wallet Address is Sanctioned |
| GET | `/contracts/{contractAddress}` | unverified (probe failed or returned an unexpected status) | Get a real-time analysis for a given contract address |
| GET | `/contracts/{contractAddress}/code-analysis` | unverified (probe failed or returned an unexpected status) | Get only the source-code findings for a contract |
| GET | `/holder-analysis/{address}` | unverified (probe failed or returned an unexpected status) | Get detailed early holder analysis for a token |
| GET | `/quick-profile/{walletAddress}` | unverified (probe failed or returned an unexpected status) | Understand the Risk Profile / Risk Exposure of an Address |
| GET | `/rwa/hci/history` | unverified (probe failed or returned an unexpected status) | Holder Concentration Index history for one token |
| GET | `/rwa/supply/history` | unverified (probe failed or returned an unexpected status) | Daily mint history for one token deployment |
| POST | `/scan/{fromAddress}/eip712` | unverified (probe failed or returned an unexpected status) | Scan EIP-712 Signed Message for Security Risks |
| POST | `/scan/{fromAddress}/transactions` | unverified (probe failed or returned an unexpected status) | Scan a Raw EVM or Solana Transaction for Security Risks |
| GET | `/source-code/{contractAddress}` | unverified (probe failed or returned an unexpected status) | Get verified source code for a contract |
| GET | `/tokens/{tokenAddress}` | unverified (probe failed or returned an unexpected status) | Get Token Economic History |
| GET | `/tokens/{tokenAddress}/pools` | unverified (probe failed or returned an unexpected status) | Get Token Pools with Risk Assessment |
| GET | `/tokens/pools/{poolAddress}` | unverified (probe failed or returned an unexpected status) | Get Pool OHLCV Data with Risk Assessment |
| GET | `/trading-lite/{address}` | unverified (probe failed or returned an unexpected status) | Get simplified token analysis with security indicators |
| POST | `/url` | unverified (probe failed or returned an unexpected status) | Project URL Risk Analysis |
| POST | `/v3/rwa/batch/structural-health` | unverified (probe failed or returned an unexpected status) | Batch structural-health for N RWA / stablecoin tokens |
| POST | `/v3/vaults/batch/grades` | unverified (probe failed or returned an unexpected status) | Batch v3 vault composite grades |
| GET | `/vaults/{address}` | unverified (probe failed or returned an unexpected status) | Get Vault Risk Detail |
| GET | `/vaults/{address}/share-price-history` | unverified (probe failed or returned an unexpected status) | Get Vault Share Price History |
| GET | `/vaults/{address}/tvl-history` | unverified (probe failed or returned an unexpected status) | Get Vault TVL History |
<!-- PENDING_ENDPOINTS:END -->

## Reading results

- Risk scores are 0-100; higher is riskier. Treat high scores as a strong signal to
  warn the user, not a final verdict.
- Sanctions: an "unknown" screening result is NOT "clean" - say screening was
  inconclusive.
- Fund-flow indicators flag exposure to OFAC-sanctioned entities, mixers, hackers,
  and drainers.
- Holder analysis: high sniper or bundled-buyer counts suggest manipulative launch
  activity.

## Errors and limits

- A 402 with no `PAYMENT-REQUIRED` header (plain JSON, `"error": "Subscription
  payment required"`) means an API-key caller's subscription is past due - this is
  not the x402 challenge and paying again won't fix it.
- A `401` on an endpoint in "Spec-declared, not yet live" means x402 isn't
  gateway-enabled there yet - it is not a bad request or a bad payment.
- Bad input comes back as a 4xx error describing the fix - retry with corrected
  arguments instead of giving up.
- Never fabricate a score if a request failed - report the failure plainly.

## Links

- x402 payment flow: https://docs.webacy.com/x402-payments
- OpenAPI spec (source of the endpoint list above): https://docs.webacy.com/openapi.json
