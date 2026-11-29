import type { DueJob } from "./scheduler.js";

export interface JobLogger {
  log(message: string): void;
  error(message: string, error: unknown): void;
}

export async function executeDueJobs(
  jobs: readonly DueJob[],
  execute: (job: DueJob) => Promise<unknown>,
  logger: JobLogger = console,
): Promise<{ succeeded: number; failed: number }> {
  let succeeded = 0;
  let failed = 0;

  for (const job of jobs) {
    try {
      await execute(job);
      succeeded += 1;
    } catch (error) {
      failed += 1;
      logger.error(`Execution failed for ${job.address}:`, error);
    }
  }

  return { succeeded, failed };
}

export type Delay = (milliseconds: number) => Promise<void>;

export async function runPollingLoop(
  poll: () => Promise<void>,
  intervalMs: number,
  shouldStop: () => boolean = () => false,
  delay: Delay = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
  onError: (error: unknown) => void = (error) =>
    console.error("Scheduler poll failed:", error),
): Promise<void> {
  const safeIntervalMs =
    Number.isSafeInteger(intervalMs) && intervalMs > 0 ? intervalMs : 5_000;

  while (!shouldStop()) {
    try {
      await poll();
    } catch (error) {
      onError(error);
    }

    if (!shouldStop()) await delay(safeIntervalMs);
  }
}
