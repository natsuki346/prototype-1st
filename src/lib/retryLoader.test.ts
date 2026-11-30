import { afterEach, describe, expect, it, vi } from 'vitest';
import { RetryLoader } from './retryLoader';

afterEach(() => { vi.useRealTimers(); });

describe('RetryLoader', () => {
  it('loads once, shares the result and reports each state', async () => {
    const load = vi.fn(async () => 'model');
    const l = new RetryLoader(load, 1000);
    const states: string[] = [l.getState()];
    l.subscribe(() => states.push(l.getState()));
    expect(await Promise.all([l.get(), l.get()])).toEqual(['model', 'model']);
    await l.get();
    expect(load).toHaveBeenCalledTimes(1);
    expect(states).toEqual(['idle', 'loading', 'ready']);
  });

  it('loads again after a failure, even when the failed load was started by a tap', async () => {
    const load = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce('model');
    const l = new RetryLoader(load, 1000);
    await expect(l.get()).rejects.toThrow('offline');
    expect(l.getState()).toBe('error');
    await expect(l.get()).rejects.toThrow('offline');
    expect(await l.get()).toBe('model');
    expect(load).toHaveBeenCalledTimes(3);
    expect(l.getState()).toBe('ready');
  });

  it('reports a load that never finishes as an error, then allows a retry', async () => {
    vi.useFakeTimers();
    const load = vi.fn<() => Promise<string>>()
      .mockReturnValueOnce(new Promise(() => undefined))
      .mockResolvedValueOnce('model');
    const l = new RetryLoader(load, 1000);
    const first = expect(l.get()).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(1000);
    await first;
    expect(l.getState()).toBe('error');
    expect(await l.get()).toBe('model');
  });
});
