import { describe, it, expect } from 'vitest';
import { TestScheduler, type ScheduleConfig } from '../services/scheduler.js';

describe('TestScheduler', () => {
  it('computes next run from cron expression', () => {
    const scheduler = new TestScheduler();
    const config: ScheduleConfig = {
      id: 's1',
      scenarioId: 'scenario-1',
      projectId: 'proj-1',
      cron: '0 */6 * * *',
      enabled: true,
    };
    const nextRun = scheduler.computeNextRun(config);
    expect(nextRun).toBeInstanceOf(Date);
    expect(nextRun.getTime()).toBeGreaterThan(Date.now());
  });

  it('skips disabled schedules', () => {
    const scheduler = new TestScheduler();
    const config: ScheduleConfig = {
      id: 's2',
      scenarioId: 'scenario-1',
      projectId: 'proj-1',
      cron: '0 0 * * *',
      enabled: false,
    };
    const due = scheduler.isDue(config);
    expect(due).toBe(false);
  });

  it('detects due schedules', () => {
    const scheduler = new TestScheduler();
    const config: ScheduleConfig = {
      id: 's3',
      scenarioId: 'scenario-1',
      projectId: 'proj-1',
      cron: '* * * * *',
      enabled: true,
      lastRunAt: new Date(Date.now() - 120000),
    };
    const due = scheduler.isDue(config);
    expect(due).toBe(true);
  });
});
