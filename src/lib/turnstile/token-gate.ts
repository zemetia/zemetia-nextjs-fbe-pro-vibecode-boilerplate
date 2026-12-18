/**
 * Client-safe holder for the single-use Turnstile token (no `payload` / `node:*` imports).
 *
 * Login requests must never leave without a token: Payload's form can be submitted before the
 * first token arrives, and — since tokens are single use and the widget is reset after each
 * attempt — a quick retry after a wrong password would otherwise go out empty and get a 403.
 * `take()` waits for the next token (up to `timeoutMs`) and consumes it so it is never reused.
 */
export interface TokenGate {
  set: (token: string) => void;
  clear: () => void;
  take: (timeoutMs?: number) => Promise<string | null>;
}

export function createTokenGate(): TokenGate {
  let token: string | null = null;
  let waiters: Array<(value: string) => void> = [];

  return {
    set(value) {
      if (!value) return;
      const pending = waiters;
      waiters = [];
      if (pending.length > 0) {
        // Hand the fresh token to the oldest waiting request; it is consumed by that request.
        const [first, ...rest] = pending;
        first?.(value);
        waiters = rest;
        return;
      }
      token = value;
    },
    clear() {
      token = null;
    },
    take(timeoutMs = 20_000) {
      if (token) {
        const value = token;
        token = null;
        return Promise.resolve(value);
      }
      return new Promise<string | null>((resolve) => {
        const waiter = (value: string) => {
          clearTimeout(timer);
          resolve(value);
        };
        const timer = setTimeout(() => {
          waiters = waiters.filter((w) => w !== waiter);
          resolve(null);
        }, timeoutMs);
        waiters.push(waiter);
      });
    },
  };
}
