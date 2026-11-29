import { readFileSync } from "node:fs";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";

const PROGRAM_ID = new PublicKey(
  "GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX",
);

const CALLER_KEYPAIR_PATH =
  process.env.CALLER_KEYPAIR_PATH ??
  "/home/codespace/.config/solana/pci-localnet.json";

// Anchor instruction discriminator for execute_job.
const EXECUTE_JOB_DISCRIMINATOR = Buffer.from([
  124, 108, 18, 54, 57, 212, 32, 35,
]);

function loadCallerKeypair(): Keypair {
  const secretKey = Uint8Array.from(
    JSON.parse(
      readFileSync(CALLER_KEYPAIR_PATH, "utf8"),
    ) as number[],
  );

  return Keypair.fromSecretKey(secretKey);
}

/**
 * Submit an execute_job transaction for a Job PDA.
 *
 * The on-chain program remains authoritative:
 * it validates whether the Job is due and whether it can execute.
 */
export async function executeJob(
  connection: Connection,
  jobAddress: string,
): Promise<string> {
  const caller = loadCallerKeypair();

  const instruction = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      {
        pubkey: new PublicKey(jobAddress),
        isSigner: false,
        isWritable: true,
      },
      {
        pubkey: caller.publicKey,
        isSigner: true,
        isWritable: false,
      },
    ],
    data: EXECUTE_JOB_DISCRIMINATOR,
  });

  const transaction = new Transaction().add(instruction);

  return sendAndConfirmTransaction(
    connection,
    transaction,
    [caller],
    { commitment: "confirmed" },
  );
}
