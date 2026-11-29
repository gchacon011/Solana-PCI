export interface JobState {
  address: string;
  jobId: bigint;
  nextRunAt: bigint;
  paused: boolean;
}

export interface DueJob extends JobState {
  overdueBySeconds: bigint;
}

/**
 * Returns unpaused jobs whose scheduled timestamp is at or before now.
 *
 * This is only an off-chain trigger filter. The on-chain program remains
 * authoritative and revalidates timing and job state.
 */
export function findDueJobs(
  jobs: readonly JobState[],
  nowUnixSeconds: bigint,
): DueJob[] {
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
    });
}
