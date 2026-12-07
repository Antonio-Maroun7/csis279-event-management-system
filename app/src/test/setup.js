/**
 * Runs before every test file (vite.config.js, test.setupFiles):
 * - adds the DOM matchers of jest-dom (toBeInTheDocument, toBeDisabled...);
 * - makes sure localStorage / sessionStorage exist. Recent Node versions
 *   define their own `localStorage` global, which is undefined unless Node is
 *   started with --localstorage-file, and it hides jsdom's: an in-memory
 *   Storage takes its place.
 * Testing Library unmounts what a test rendered by itself (globals: true);
 * tests that use the token storage empty it in their own beforeEach.
 */
import "@testing-library/jest-dom/vitest";

/** A minimal Web Storage kept in memory (the API tokenStorage.js uses). */
class MemoryStorage {
  #items = new Map();

  /** @returns {number} how many keys are stored */
  get length() {
    return this.#items.size;
  }

  /**
   * @param {number} index position of the key
   * @returns {string|null} the key at that position
   */
  key(index) {
    return [...this.#items.keys()][index] ?? null;
  }

  /**
   * @param {string} key
   * @returns {string|null} the value, or null
   */
  getItem(key) {
    return this.#items.has(key) ? this.#items.get(key) : null;
  }

  /**
   * @param {string} key
   * @param {string} value stored as text, like the browser does
   */
  setItem(key, value) {
    this.#items.set(key, String(value));
  }

  /** @param {string} key */
  removeItem(key) {
    this.#items.delete(key);
  }

  /** Removes every key. */
  clear() {
    this.#items.clear();
  }
}

for (const name of ["localStorage", "sessionStorage"]) {
  let works = false;
  try {
    works = typeof globalThis[name]?.getItem === "function";
  } catch {
    works = false;
  }
  if (!works) {
    const storage = new MemoryStorage();
    for (const target of [globalThis, globalThis.window].filter(Boolean)) {
      Object.defineProperty(target, name, {
        value: storage,
        configurable: true,
        writable: true,
      });
    }
  }
}
