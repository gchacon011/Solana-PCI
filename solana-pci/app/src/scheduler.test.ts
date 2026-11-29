import assert from "node:assert/strict";
import { findDueJobs, type JobState } from "./scheduler.js";

const jobs: JobState[] = [
  {
    address: "job-future",
    jobId: 3n,
    nextRunAt: 2000n,
    paused: false,
  },
  {
    address: "job-due",
    jobId: 1n,
    nextRunAt: 1000n,
    paused: false,
  },
  {
    address: "job-paused",
    jobId: 2n,
    nextRunAt: 900n,
    paused: true,
  },
];

const due = findDueJobs(jobs, 1000n);

assert.equal(due.length, 1);
assert.equal(due[0].address, "job-due");
assert.equal(due[0].overdueBySeconds, 0n);

console.log("Scheduler filter tests passed.");
