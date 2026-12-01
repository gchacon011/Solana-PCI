import assert from "node:assert/strict";
import { createHash } from "node:crypto";

process.env.NODE_ENV = "test";
const { recordSaleData } = await import("./blink-server.js");

const data = recordSaleData(0x0102_0304_0506_0708n, 3n);
const discriminator = createHash("sha256").update("global:record_sale").digest().subarray(0, 8);
assert.deepEqual(data.subarray(0, 8), discriminator);
assert.equal(data.length, 24, "record_sale data has discriminator + two u64 args");
assert.equal(data.readBigUInt64LE(8), 0x0102_0304_0506_0708n);
assert.equal(data.readBigUInt64LE(16), 3n);
console.log("POS Blink instruction tests passed.");
