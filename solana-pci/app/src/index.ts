import { Connection } from "@solana/web3.js";
import { findDueJobs } from "./scheduler.js";
import { fetchJobs } from "./rpc.js";

const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8899";

async function main(): Promise<void> {
  const connection = new Connection(RPC_URL, "confirmed");

  console.log("Solana PCI Scheduler");
  console.log(`RPC endpoint: ${RPC_URL}`);

  const currentTime = BigInt(Math.floor(Date.now() / 1000));

  const jobs = await fetchJobs(connection);
  const dueJobs = findDueJobs(jobs, currentTime);

  console.log(`Registered jobs: ${jobs.length}`);
  console.log(`Due jobs: ${dueJobs.length}`);

  for (const job of dueJobs) {
    console.log(
      `Due job: ${job.address} | ` +
      `Job ID: ${job.jobId} | ` +
      `Overdue: ${job.overdueBySeconds}s`,
    );
  }
}

main().catch((error: unknown) => {
  console.error("Scheduler failed:", error);
  process.exitCode = 1;
});
