import { Connection, PublicKey } from "@solana/web3.js";

const RPC_URL = "http://127.0.0.1:8899";
const JOB_ADDRESS =
  "2sMZfH6P33WfpEQ5KY7SmMFY7f49V4UdsJRsN6SFQQuH";
const PROGRAM_ID =
  new PublicKey("GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX");

async function main(): Promise<void> {
  const connection = new Connection(RPC_URL, "confirmed");
  const address = new PublicKey(JOB_ADDRESS);
  const account = await connection.getAccountInfo(address, "confirmed");

  if (!account) {
    throw new Error("Job account not found on local validator");
  }

  if (!account.owner.equals(PROGRAM_ID)) {
    throw new Error("Job account is not owned by the Solana PCI program");
  }

  const data = account.data;

  if (data.length !== 82) {
    throw new Error(`Unexpected Job account size: ${data.length}`);
  }

  const nextRunAt = data.readBigInt64LE(56);
  const lastRunAt = data.readBigInt64LE(64);
  const executionCount = data.readBigUInt64LE(72);
  const paused = data.readUInt8(80) === 1;

  console.log("Job address:", JOB_ADDRESS);
  console.log("Execution count:", executionCount.toString());
  console.log("Last run timestamp:", lastRunAt.toString());
  console.log(
    "Last run UTC:",
    lastRunAt > 0n
      ? new Date(Number(lastRunAt) * 1000).toISOString()
      : "Not executed yet",
  );
  console.log("Next run timestamp:", nextRunAt.toString());
  console.log(
    "Next run UTC:",
    new Date(Number(nextRunAt) * 1000).toISOString(),
  );
  console.log("Paused:", paused);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
