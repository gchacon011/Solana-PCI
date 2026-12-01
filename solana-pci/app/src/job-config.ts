import { homedir } from "node:os";
import { join } from "node:path";
const DEFAULT_LOCALNET_RPC_URL = "http://127.0.0.1:8899";
const DEFAULT_LOCALNET_WALLET_PATH = join(
  homedir(),
  ".config",
  "solana",
  "pci-localnet.json",
);
const MAX_U64 = (1n << 64n) - 1n;

type Environment = Readonly<Record<string, string | undefined>>;

export interface TestJobConfig {
  rpcUrl: string;
  walletPath: string;
  jobId: bigint;
  intervalSeconds: bigint;
}

function positiveU64(name: string, value: string): bigint {
  if (!/^\d+$/.test(value)) {
    throw new Error(`${name} must be a positive integer`);
  }

  const parsed = BigInt(value);
  if (parsed <= 0n || parsed > MAX_U64) {
    throw new Error(`${name} must be between 1 and ${MAX_U64}`);
  }

  return parsed;
}

export function getTestJobConfig(env: Environment = process.env): TestJobConfig {
  const rpcUrl = env.RPC_URL?.trim() || DEFAULT_LOCALNET_RPC_URL;
  let parsedRpcUrl: URL;
  try {
    parsedRpcUrl = new URL(rpcUrl);
  } catch {
    throw new Error("RPC_URL must be a valid HTTP or HTTPS URL");
  }

  if (parsedRpcUrl.protocol !== "http:" && parsedRpcUrl.protocol !== "https:") {
    throw new Error("RPC_URL must use HTTP or HTTPS");
  }

  const isLocalRpc = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]).has(
    parsedRpcUrl.hostname,
  );
  const configuredWalletPath = env.WALLET_PATH?.trim();
  if (!isLocalRpc && !configuredWalletPath) {
    throw new Error(
      "WALLET_PATH is required for non-local RPC endpoints; use a dedicated funded test wallet",
    );
  }

  return {
    rpcUrl,
    walletPath:
      configuredWalletPath ?? DEFAULT_LOCALNET_WALLET_PATH,
    jobId: positiveU64("JOB_ID", env.JOB_ID ?? "1"),
    intervalSeconds: positiveU64("JOB_INTERVAL_SECONDS", env.JOB_INTERVAL_SECONDS ?? "60"),
  };
}
