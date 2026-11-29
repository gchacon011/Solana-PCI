import { readFileSync } from "node:fs";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";

const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8899";

const PROGRAM_ID = new PublicKey(
  "GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX",
);

const WALLET_PATH = "/home/codespace/.config/solana/pci-localnet.json";

async function main(): Promise<void> {
  const secretKey = Uint8Array.from(
    JSON.parse(readFileSync(WALLET_PATH, "utf8")) as number[],
  );

  const authority = Keypair.fromSecretKey(secretKey);
  const connection = new Connection(RPC_URL, "confirmed");

  const jobId = 1n;
  const intervalSeconds = 60n;
  const firstRunAt = BigInt(Math.floor(Date.now() / 1000)) + 10n;

  const jobIdBytes = Buffer.alloc(8);
  jobIdBytes.writeBigUInt64LE(jobId);

  const [jobPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("job"),
      authority.publicKey.toBuffer(),
      jobIdBytes,
    ],
    PROGRAM_ID,
  );

  const existingAccount = await connection.getAccountInfo(jobPda);

  if (existingAccount) {
    console.log(`Test Job already exists: ${jobPda.toBase58()}`);
    return;
  }

  // Anchor instruction discriminator for create_job.
  const discriminator = Buffer.from([
    178, 130, 217, 110, 100, 27, 82, 119,
  ]);

  // Borsh arguments: u64 job_id, u64 interval_seconds, i64 first_run_at.
  const args = Buffer.alloc(24);
  args.writeBigUInt64LE(jobId, 0);
  args.writeBigUInt64LE(intervalSeconds, 8);
  args.writeBigInt64LE(firstRunAt, 16);

  const instruction = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      {
        pubkey: authority.publicKey,
        isSigner: true,
        isWritable: true,
      },
      {
        pubkey: jobPda,
        isSigner: false,
        isWritable: true,
      },
      {
        pubkey: SystemProgram.programId,
        isSigner: false,
        isWritable: false,
      },
    ],
    data: Buffer.concat([discriminator, args]),
  });

  const transaction = new Transaction().add(instruction);

  const signature = await sendAndConfirmTransaction(
    connection,
    transaction,
    [authority],
    { commitment: "confirmed" },
  );

  console.log("Created local test Job");
  console.log(`Job PDA: ${jobPda.toBase58()}`);
  console.log(`Job ID: ${jobId}`);
  console.log(`Interval: ${intervalSeconds} seconds`);
  console.log(`First run timestamp: ${firstRunAt}`);
  console.log(`Transaction: ${signature}`);
}

main().catch((error: unknown) => {
  console.error("Test Job creation failed:", error);
  process.exitCode = 1;
});
