export type ScheduleConfig = {
  id: string;
  scenarioId: string;
  projectId: string;
  cron: string;
  enabled: boolean;
  lastRunAt?: Date;
  nextRunAt?: Date;
};

export class TestScheduler {
  computeNextRun(config: ScheduleConfig): Date {
    const parts = config.cron.split(' ');
    const now = new Date();

    if (parts[0] === '*') {
      return new Date(now.getTime() + 60000);
    }
    if (parts[1]?.startsWith('*/')) {
      const hours = parseInt(parts[1].slice(2), 10);
      const next = new Date(now);
      next.setHours(next.getHours() + hours, 0, 0, 0);
      return next;
    }

    const next = new Date(now);
    next.setDate(next.getDate() + 1);
    next.setHours(0, 0, 0, 0);
    return next;
  }

  isDue(config: ScheduleConfig): boolean {
    if (!config.enabled) return false;
    if (!config.lastRunAt) return true;

    const interval = this.getIntervalMs(config);
    return Date.now() - config.lastRunAt.getTime() >= interval;
  }

  private getIntervalMs(config: ScheduleConfig): number {
    const parts = config.cron.split(' ');
    if (parts[0] === '*') return 60000;
    if (parts[1]?.startsWith('*/')) {
      return parseInt(parts[1].slice(2), 10) * 3600000;
    }
    return 86400000;
  }
}
