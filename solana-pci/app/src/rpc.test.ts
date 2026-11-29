import assert from "node:assert/strict";
import {
  decodeJobAccount,
  JOB_ACCOUNT_SIZE,
  JOB_DISCRIMINATOR,
} from "./rpc.js";

function makeJobAccount(): Buffer {
  const data = Buffer.alloc(JOB_ACCOUNT_SIZE);

  Buffer.from(JOB_DISCRIMINATOR).copy(data, 0);

  // Authority: 32 bytes
  Buffer.alloc(32, 7).copy(data, 8);

  // job_id = 42
  data.writeBigUInt64LE(42n, 40);

  // interval_seconds = 60
  data.writeBigUInt64LE(60n, 48);

  // next_run_at = 1700000000
  data.writeBigInt64LE(1700000000n, 56);

  // last_run_at = 1699999940
  data.writeBigInt64LE(1699999940n, 64);

  // execution_count = 3
  data.writeBigUInt64LE(3n, 72);

  // paused = false, bump = 255
  data.writeUInt8(0, 80);
  data.writeUInt8(255, 81);

  return data;
}

const decoded = decodeJobAccount("test-job-address", makeJobAccount());

assert.equal(decoded.address, "test-job-address");
assert.equal(decoded.jobId, 42n);
assert.equal(decoded.nextRunAt, 1700000000n);
assert.equal(decoded.paused, false);

assert.throws(
  () => decodeJobAccount("bad-size", Buffer.alloc(10)),
  /Invalid Job account size/,
);

const badDiscriminator = makeJobAccount();
badDiscriminator[0] = 0;

assert.throws(
  () => decodeJobAccount("bad-discriminator", badDiscriminator),
  /Invalid Job account discriminator/,
);

const badPaused = makeJobAccount();
badPaused.writeUInt8(2, 80);

assert.throws(
  () => decodeJobAccount("bad-paused", badPaused),
  /Invalid paused flag/,
);

console.log("RPC account decoder tests passed.");
