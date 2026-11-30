import bs58 from "bs58";
import { Connection, PublicKey } from "@solana/web3.js";
import type { JobState } from "./scheduler.js";

export const PROGRAM_ID = new PublicKey(
  "GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX",
);

export const JOB_ACCOUNT_SIZE = 82;

export const JOB_DISCRIMINATOR = Uint8Array.from([
  75, 124, 80, 203, 161, 180, 202, 80,
]);

/**
 * Decode a Job account using the Anchor account layout.
 * Rejects malformed data instead of silently accepting it.
 */
export function decodeJobAccount(
  address: string,
  data: Buffer,
): JobState {
  if (data.length !== JOB_ACCOUNT_SIZE) {
    throw new Error(
      `Invalid Job account size: expected ${JOB_ACCOUNT_SIZE}, got ${data.length}`,
    );
  }

  const discriminator = data.subarray(0, 8);

  if (!Buffer.from(discriminator).equals(Buffer.from(JOB_DISCRIMINATOR))) {
    throw new Error("Invalid Job account discriminator");
  }

  const pausedByte = data.readUInt8(80);

  if (pausedByte !== 0 && pausedByte !== 1) {
    throw new Error(`Invalid paused flag: ${pausedByte}`);
  }

  const authority = bs58.encode(data.subarray(8, 40));
  const jobId = data.readBigUInt64LE(40);
  const nextRunAt = data.readBigInt64LE(56);

  return {
    address,
    jobId,
    nextRunAt,
    paused: pausedByte === 1,
  };
}

/**
 * Fetch all Job accounts owned by the Solana PCI program.
 * Filters by Anchor discriminator and exact account size.
 */
export async function fetchJobs(
  connection: Connection,
): Promise<JobState[]> {
  const accounts = await connection.getProgramAccounts(PROGRAM_ID, {
    commitment: "confirmed",
    filters: [
      {
        memcmp: {
          offset: 0,
          bytes: bs58.encode(JOB_DISCRIMINATOR),
        },
      },
      {
        dataSize: JOB_ACCOUNT_SIZE,
      },
    ],
  });

  return accounts.map(({ pubkey, account }) =>
    decodeJobAccount(pubkey.toBase58(), account.data),
  );
}
