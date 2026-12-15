# Webacy

Webacy gives Claude read-only crypto risk data. Ask about a wallet, token, stablecoin
or DeFi vault, and Claude looks it up with Webacy and explains the risk score and the
reasons behind it.

## What it does

The plugin has three skills and one connector, the Webacy MCP server:

- **check-address-risk**: risk score, sanctions screening, issuer freezes, and exposure
  to mixers, hackers and drainers for a wallet or contract address.
- **check-token-risk**: honeypot and scam flags, taxes, ownership, liquidity, holder
  concentration, and sniper or bundled buying at launch.
- **check-stablecoin-vault-risk**: depeg risk for stablecoins, real-world assets (RWAs)
  and other pegged tokens, and risk for ERC-4626 vaults, with Webacy's A+ to F grades.

Scores go from 0 to 100, and higher is riskier.

## Set up

1. Install the plugin.
2. Connect **Webacy** under the plugin's connectors. In Claude Code, run `/mcp` and
   authenticate the Webacy server.
3. Sign in with your Webacy account. You can create one at
   [developers.webacy.com](https://developers.webacy.com). Lookups count toward your
   Webacy plan.

## Example prompts

- Is this wallet safe to send funds to? 0x098B716B8Aaf21512996dC57EB0615e2383E2f96 on
  Ethereum
- Check this Ethereum token for honeypot or scam risk:
  0x6982508145454Ce325dDbE47a25d4ec3d2311933
- What is the current depeg risk for USDC on Ethereum?
- Which USDC vaults on Ethereum with at least USD 5,000,000 in TVL have the lowest risk?

## What it sends, and where

- **Lookups go to `api.webacy.com`.** Claude sends the address, chain and filters of each
  lookup. To answer, Webacy may look the address up with blockchain nodes and other data
  providers.
- **Sign-in happens at `auth.webacy.com`** with OAuth. The plugin holds no API key,
  password or other secret.

The plugin has no scripts or hooks, runs no code on your computer, and stores nothing
itself. Webacy handles the data it receives under its
[privacy policy](https://www.webacy.com/privacy-policy).

## What it never does

- It never moves funds, places trades, signs transactions or connects to a wallet.
- It never asks for a private key or seed phrase.
- It never gives financial advice. Scores are risk signals, not a guarantee that
  something is safe. When a check is inconclusive, it says so.

## Help

- [Documentation](https://docs.webacy.com/integrations/mcp-server)
- [Contact support](https://developers.webacy.com/contact)
- [Terms of use](https://developers.webacy.com/terms-of-use)

Released under the MIT license.
