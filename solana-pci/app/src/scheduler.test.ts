import assert from "node:assert/strict";
import { executeDueJobs, runPollingLoop } from "./runner.js";
import { findDueJobs, type DueJob, type JobState } from "./scheduler.js";

const jobs: JobState[] = [
  { address: "future", jobId: 4n, nextRunAt: 2_000n, paused: false },
  { address: "paused", jobId: 3n, nextRunAt: 900n, paused: true },
  { address: "oldest", jobId: 1n, nextRunAt: 100n, paused: false },
  { address: "newer", jobId: 2n, nextRunAt: 950n, paused: false },
];

const due = findDueJobs(jobs, 1_000n, 1);
assert.equal(due.length, 1, "catch-up is bounded to the requested batch size");
assert.equal(due[0].address, "oldest", "oldest overdue job runs first");
assert.equal(due[0].overdueBySeconds, 900n);
assert.equal(
  findDueJobs(jobs, 1_000n).some((job) => job.address === "paused"),
  false,
  "paused jobs are never scheduled",
);
assert.equal(findDueJobs(jobs, 1_000n, 0).length, 0);

const dueJobs: DueJob[] = [
  { address: "fails", jobId: 5n, nextRunAt: 1n, paused: false, overdueBySeconds: 1n },
  { address: "succeeds", jobId: 6n, nextRunAt: 1n, paused: false, overdueBySeconds: 1n },
];
const errors: string[] = [];
let attempts = 0;
const outcome = await executeDueJobs(
  dueJobs,
  async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("expected failure");
  },
  {
    log: () => {},
    error: (message) => errors.push(message),
  },
);
assert.deepEqual(outcome, { succeeded: 1, failed: 1 });
assert.equal(attempts, 2, "one failed execution does not block later jobs");
assert.equal(errors.length, 1);

let polls = 0;
let delays = 0;
let pollErrors = 0;
await runPollingLoop(
  async () => {
    polls += 1;
    if (polls === 1) throw new Error("temporary RPC failure");
  },
  25,
  () => polls >= 2,
  async (milliseconds) => {
    assert.equal(milliseconds, 25);
    delays += 1;
  },
  () => {
    pollErrors += 1;
  },
);
assert.equal(polls, 2, "polling resumes after a transient poll failure");
assert.equal(delays, 1);
assert.equal(pollErrors, 1);

console.log("Scheduler tests passed.");
