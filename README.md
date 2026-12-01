# Solana PCI · POS MVP and quick-sale Action

Solana PCI combines an Anchor program with an off-chain scheduler prototype. The POS milestone adds store, product, customer, inventory, and sale accounts. Its Solana Action / Blink presents a fixed sale offer at `/venta-rapida`; the merchant reviews and signs the existing `record_sale` instruction. It records the sale and reduces stock. It does **not** collect customer payment or convert the POS currency into SOL.

## POS program

The Anchor program is in `solana-pci/`. It includes authority-controlled store and product setup, product updates and restocking, customer records, and sale receipts. Prices use the store currency's minor units; the on-chain program validates active status and inventory and updates the stock and receipt atomically.

Before using the Action, deploy the program to the cluster configured by `RPC_URL` and create a store, product, and customer there. The merchant authority must have enough SOL on that cluster for the transaction fee and rent for the sale PDA. Use test data and Devnet SOL for a demo.

## Run the workshop-style quick-sale card

Use Node 22.12 or newer. The example targets Devnet and uses only public account addresses/IDs in its local config. It contains no merchant secret key.

```bash
cd solana-pci/app
npm install
cp .env.blink.example .env.blink.local
```

Edit `.env.blink.local` with the public merchant authority, customer wallet, existing product ID, an unused sale ID, and fixed quantity. Ensure the selected program and POS accounts are already deployed on the cluster in `RPC_URL`. Keep this local file private; it is ignored by Git.

Start the API and card in two terminals:

```bash
# Terminal 1
cd solana-pci/app
npm run blink:api
```

```bash
# Terminal 2
cd solana-pci/app
npm run blink:ui
```

Open `http://localhost:5173/venta-rapida`. Solflare (or a compatible injected wallet) must be connected as the configured merchant authority. The UI and API verify the fixed program, instruction data, account addresses, signer/writable flags, product status, stock, and unused sale ID before prompting the wallet. A wallet signature is required to execute the transaction.

## Action endpoints and workshop checks

- `GET /actions.json` maps `/venta-rapida` to `/api/actions/venta-rapida`.
- `GET /api/actions/venta-rapida` reads and describes the current on-chain offer without changing state or requiring a wallet.
- `POST /api/actions/venta-rapida` accepts only the configured merchant address and returns an unsigned base64 transaction. The offer fields are fixed in local configuration; callers cannot choose another customer, product, quantity, or sale ID.
- `GET /api/actions/venta-rapida/status` reads the configured receipt and product inventory so the card can verify the on-chain before/after state after confirmation.
- `OPTIONS /api/actions/venta-rapida` and CORS headers support browser/Action clients. CORS does not authorize program writes.
- The card checks the transaction before wallet approval, then links to the Devnet Explorer signature and verifies the sale receipt and remaining stock.
- A duplicate sale ID or unavailable stock is rejected before the wallet prompt. A different wallet receives `403`; the on-chain signer constraint remains authoritative even if a caller bypasses the API.

`BLINK_ORIGIN` must match the browser-visible origin and is used for the card icon. Add any additional permitted Action clients to `BLINK_ALLOWED_ORIGINS` as a comma-separated list. For a Codespaces forwarded port, use its browser-facing HTTPS origin for both settings.

## Checks

```bash
cd solana-pci/app
npm run typecheck
npm test
```

```bash
cd solana-pci
cargo fmt --all -- --check
cargo test --workspace
```

The Action instruction encoding test checks Anchor's `record_sale` discriminator and its two `u64` arguments. POS program tests cover inventory changes, inactive/insufficient stock, and authority checks. Wallet signing and Devnet confirmation remain a manual end-to-end step; do not repeat a sale while its Explorer signature is pending.

## Scheduler

The off-chain scheduler remains in `solana-pci/app/src/` and the recurring-job program instructions remain in the same Anchor workspace. Its polling worker is a separate feature from the POS Action.

## Program configuration and safety

- Program ID: `GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX`
- The repository's Anchor provider defaults to localnet; Action RPC is set independently by `RPC_URL`.
- Do not run `anchor keys sync` or deploy until the program ID and matching program keypair have been intentionally resolved.
- Never commit wallet keypairs, secrets, or `.env.blink.local`.
- This prototype is not audited or production-ready. It records sales; it is not a payment processor.

## Devnet validation runbook

See [docs/devnet-validation.md](docs/devnet-validation.md) for the deployment and worker procedure. The end-to-end milestone remains pending until Devnet execution is confirmed.
