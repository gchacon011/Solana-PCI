# Devnet end-to-end validation

This milestone is not complete until the program is deployed on Devnet, a scheduled job is created, the worker executes it, and the resulting on-chain state is confirmed. The code-level scheduler tests do not replace that end-to-end check.

## Use a dedicated test wallet

Use a Devnet-only keypair stored outside this repository. Do not reuse the localnet keypair or commit the key. The current program binary has a rent-exempt minimum of 0.815848 SOL; deployment buffers, transaction fees, and the job account require additional SOL. Recheck the balance and current rent immediately before deploying.

```sh
export RPC_URL=https://api.devnet.solana.com
export WALLET_PATH=/secure/path/to/devnet-test-wallet.json
solana balance --url "$RPC_URL" --keypair "$WALLET_PATH"
```

## Build and deploy

From the \`solana-pci\` Anchor directory:

```sh
anchor build
anchor deploy --provider.cluster devnet --provider.wallet "$WALLET_PATH"
solana program show <PROGRAM_ID_FROM_CREATE_TEST_JOB> --url "$RPC_URL"
```

Confirm the deployed program ID matches \`PROGRAM_ID\` in \`app/src/create-test-job.ts\`. Deployment writes Devnet state and consumes Devnet SOL.

## Create a job and run the worker

Choose a job ID that is unused on Devnet. The job creator requires \`WALLET_PATH\` for every non-loopback RPC endpoint; it defaults to the Codespaces localnet wallet only for loopback RPC. Job IDs and intervals must be positive 64-bit integers.

```sh
cd app
RPC_URL="$RPC_URL" WALLET_PATH="$WALLET_PATH" JOB_ID=42 JOB_INTERVAL_SECONDS=60 npm run create-job
RPC_URL="$RPC_URL" SCHEDULER_POLL_INTERVAL_MS=5000 npm run dev
```

The first execution is scheduled about ten seconds after creation. Confirm the worker execution logs, transaction signature, and updated on-chain account on Devnet. An existing job ID is reported without being changed.

## Operational limits

- Each poll selects up to ten due, unpaused jobs, oldest due time first. Larger backlogs are handled over later polls.
- A transient poll failure is logged and the worker retries on the next interval. The on-chain program remains authoritative and may reject jobs whose state or timing changed.
- Localnet data is separate. Do not reset the local validator ledger as part of Devnet deployment or verification.
