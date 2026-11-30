export interface JobState {
  address: string;
  jobId: bigint;
  nextRunAt: bigint;
  paused: boolean;
}

export interface DueJob extends JobState {
  overdueBySeconds: bigint;
}

export const DEFAULT_MAX_DUE_JOBS_PER_POLL = 10;

/**
 * Returns the oldest unpaused jobs that are due, bounded to avoid an
 * unbounded transaction burst after downtime. The on-chain program remains
 * authoritative and revalidates timing and job state before execution.
 */
export function findDueJobs(
  jobs: readonly JobState[],
  nowUnixSeconds: bigint,
  maxDueJobs = DEFAULT_MAX_DUE_JOBS_PER_POLL,
): DueJob[] {
  const limit = Number.isFinite(maxDueJobs)
    ? Math.max(0, Math.floor(maxDueJobs))
    : DEFAULT_MAX_DUE_JOBS_PER_POLL;

  return jobs
    .filter((job) => !job.paused && job.nextRunAt <= nowUnixSeconds)
    .map((job) => ({
      ...job,
      overdueBySeconds: nowUnixSeconds - job.nextRunAt,
    }))
    .sort((a, b) => {
      if (a.nextRunAt < b.nextRunAt) return -1;
      if (a.nextRunAt > b.nextRunAt) return 1;
      return a.address.localeCompare(b.address);
    })
    .slice(0, limit);
}
