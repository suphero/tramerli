export interface Env {
  DB: D1Database;
  EVDS_API_KEY: string;
}

export default {
  async scheduled(_event: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // Wired in Task 6.
  },
};
