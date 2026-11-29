import { Connection } from "@solana/web3.js";
import { executeJob } from "./executor.js";
import { fetchJobs } from "./rpc.js";
import { findDueJobs } from "./scheduler.js";
import { executeDueJobs, runPollingLoop } from "./runner.js";

const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8899";
const configuredPollInterval = Number(process.env.SCHEDULER_POLL_INTERVAL_MS);
const POLL_INTERVAL_MS =
  Number.isSafeInteger(configuredPollInterval) && configuredPollInterval > 0
    ? configuredPollInterval
    : 5_000;

async function pollOnce(connection: Connection): Promise<void> {
  const nowUnixSeconds = BigInt(Math.floor(Date.now() / 1_000));
  const jobs = await fetchJobs(connection);
  const dueJobs = findDueJobs(jobs, nowUnixSeconds);

  console.log(
    `Registered jobs: ${jobs.length}; due this poll: ${dueJobs.length}`,
  );

  await executeDueJobs(
    dueJobs,
    (job) => executeJob(connection, job.address),
    {
      log: (message) => console.log(message),
      error: (message, error) => console.error(message, error),
    },
  );
}

async function main(): Promise<void> {
  const connection = new Connection(RPC_URL, "confirmed");
  console.log("Solana PCI scheduler");
  console.log(`RPC endpoint: ${RPC_URL}`);
  console.log(`Polling interval: ${POLL_INTERVAL_MS}ms`);

  await runPollingLoop(
    () => pollOnce(connection),
    POLL_INTERVAL_MS,
    () => false,
  );
}

main().catch((error: unknown) => {
  console.error("Scheduler stopped unexpectedly:", error);
  process.exitCode = 1;
});
