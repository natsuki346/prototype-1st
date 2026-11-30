// Loads something slow once, shares the result, and can be retried after a failure.
// Kept free of MediaPipe and browser APIs so it is unit-testable.

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';

export class RetryLoader<T> {
  private state: LoadState = 'idle';
  private current: Promise<T> | null = null;
  private listeners = new Set<() => void>();

  /** A load that takes longer than timeoutMs counts as failed, so the UI never waits forever. */
  constructor(private load: () => Promise<T>, private timeoutMs: number) {}

  getState = (): LoadState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  /** The shared result. Starts a load if none is running or done; a failed load is never reused. */
  get(): Promise<T> {
    if (this.current) return this.current;
    this.set('loading');
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('load timed out')), this.timeoutMs);
    });
    this.current = Promise.race([this.load(), timeout]).then(
      value => { clearTimeout(timer); this.set('ready'); return value; },
      error => { clearTimeout(timer); this.current = null; this.set('error'); throw error; },
    );
    return this.current;
  }

  private set(state: LoadState) {
    this.state = state;
    this.listeners.forEach(l => l());
  }
}
