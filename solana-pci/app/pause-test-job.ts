import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";

const RPC_URL = "http://127.0.0.1:8899";
const PROGRAM_ID = new PublicKey(
  "GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX"
);
const WALLET_PATH =
  "/home/codespace/.config/solana/pci-localnet.json";

async function main() {
  const secretKey = Uint8Array.from(
    JSON.parse(readFileSync(WALLET_PATH, "utf8"))
  );
  const authority = Keypair.fromSecretKey(secretKey);

  const jobId = Buffer.alloc(8);
  jobId.writeBigUInt64LE(1n);

  const [jobPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("job"),
      authority.publicKey.toBuffer(),
      jobId,
    ],
    PROGRAM_ID
  );

  // Anchor instruction discriminator for "set_job_paused"
  const discriminator = createHash("sha256")
    .update("global:set_job_paused")
    .digest()
    .subarray(0, 8);

  // Borsh bool: true = 1
  const instructionData = Buffer.concat([
    discriminator,
    Buffer.from([1]),
  ]);

  const instruction = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      {
        pubkey: authority.publicKey,
        isSigner: true,
        isWritable: false,
      },
      {
        pubkey: jobPda,
        isSigner: false,
        isWritable: true,
      },
    ],
    data: instructionData,
  });

  const connection = new Connection(RPC_URL, "confirmed");

  console.log("Authority:", authority.publicKey.toBase58());
  console.log("Job account:", jobPda.toBase58());
  console.log("Pausing Job ID 1...");

  const signature = await sendAndConfirmTransaction(
    connection,
    new Transaction().add(instruction),
    [authority],
    { commitment: "confirmed" }
  );

  console.log("Pause transaction confirmed:", signature);
  console.log("Job ID 1 is now paused.");
}

main().catch((error) => {
  console.error("Pause failed:", error);
  process.exit(1);
});
