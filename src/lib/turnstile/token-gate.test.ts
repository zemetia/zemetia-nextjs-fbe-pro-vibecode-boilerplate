import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTokenGate } from './token-gate';

afterEach(() => {
  vi.useRealTimers();
});

describe('createTokenGate', () => {
  it('returns an available token immediately and consumes it (single use)', async () => {
    const gate = createTokenGate();
    gate.set('t1');
    await expect(gate.take()).resolves.toBe('t1');
    vi.useFakeTimers();
    const second = gate.take(1000);
    vi.advanceTimersByTime(1000);
    await expect(second).resolves.toBeNull();
  });

  it('waits for the next token when the login is submitted before one is ready', async () => {
    const gate = createTokenGate();
    const pending = gate.take(5000);
    gate.set('fresh');
    await expect(pending).resolves.toBe('fresh');
  });

  it('a retry right after a failed attempt waits for the re-issued token instead of sending none', async () => {
    const gate = createTokenGate();
    gate.set('first');
    await expect(gate.take()).resolves.toBe('first');
    // Widget was reset after the failed attempt; the user clicks Login again immediately.
    const retry = gate.take(5000);
    gate.set('second');
    await expect(retry).resolves.toBe('second');
  });

  it('resolves null after the timeout so the request is not held forever', async () => {
    vi.useFakeTimers();
    const gate = createTokenGate();
    const pending = gate.take(3000);
    vi.advanceTimersByTime(3000);
    await expect(pending).resolves.toBeNull();
    // A late token is kept for the next attempt, not handed to the timed-out waiter.
    gate.set('late');
    await expect(gate.take()).resolves.toBe('late');
  });

  it('clear() drops an expired token so it is never sent', async () => {
    vi.useFakeTimers();
    const gate = createTokenGate();
    gate.set('old');
    gate.clear();
    const pending = gate.take(1000);
    vi.advanceTimersByTime(1000);
    await expect(pending).resolves.toBeNull();
  });
});
