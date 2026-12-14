// True while some request has waited longer than SLOW_AFTER_MS: the UI then says the server is starting.
export const SLOW_AFTER_MS = 4000;

let slowCount = 0;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

export function subscribeServerStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isServerSlow = (): boolean => slowCount > 0;

// Call before a request; call the returned function when it ends.
export function trackRequest(): () => void {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    slowCount++;
    emit();
  }, SLOW_AFTER_MS);
  return () => {
    clearTimeout(timer);
    if (slow) {
      slowCount--;
      emit();
    }
  };
}
