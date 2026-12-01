import { homedir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { getTestJobConfig } from "./job-config.js";

const defaults = getTestJobConfig({});
assert.equal(defaults.rpcUrl, "http://127.0.0.1:8899");
assert.equal(
  defaults.walletPath,
  join(homedir(), ".config", "solana", "pci-localnet.json"),
);
assert.equal(defaults.jobId, 1n);
assert.equal(defaults.intervalSeconds, 60n);

assert.throws(
  () => getTestJobConfig({ RPC_URL: "https://api.devnet.solana.com" }),
  /WALLET_PATH is required/,
);

const devnet = getTestJobConfig({
  RPC_URL: "https://api.devnet.solana.com",
  WALLET_PATH: "/secure/devnet-test-wallet.json",
  JOB_ID: "42",
  JOB_INTERVAL_SECONDS: "300",
});
assert.equal(devnet.rpcUrl, "https://api.devnet.solana.com");
assert.equal(devnet.walletPath, "/secure/devnet-test-wallet.json");
assert.equal(devnet.jobId, 42n);
assert.equal(devnet.intervalSeconds, 300n);

assert.throws(() => getTestJobConfig({ JOB_ID: "0" }), /JOB_ID must be between/);
assert.throws(
  () => getTestJobConfig({ JOB_INTERVAL_SECONDS: "1.5" }),
  /JOB_INTERVAL_SECONDS must be a positive integer/,
);
assert.throws(
  () => getTestJobConfig({ RPC_URL: "ftp://localhost:8899" }),
  /RPC_URL must use HTTP or HTTPS/,
);

console.log("Job configuration tests passed");
