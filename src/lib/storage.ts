/** Browser storage kept separate per account, so shared computers don't mix people's resumes. */
export function userStorage(userId: string) {
  const keyFor = (name: string) => `tailorcraftedcv:${userId}:${name}`;

  return {
    keyFor,
    read<T>(name: string, fallback: T, legacyKey?: string): T {
      try {
        let raw = localStorage.getItem(keyFor(name));
        if (raw === null && legacyKey) {
          // Data saved before accounts existed goes to the first person who signs in here.
          raw = localStorage.getItem(legacyKey);
          if (raw !== null) {
            localStorage.setItem(keyFor(name), raw);
            localStorage.removeItem(legacyKey);
          }
        }
        return raw === null ? fallback : (JSON.parse(raw) as T);
      } catch {
        return fallback;
      }
    },
    /** Returns false when the browser refuses, e.g. because storage is full. */
    write(name: string, value: unknown): boolean {
      try {
        localStorage.setItem(keyFor(name), JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
  };
}
