import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ApiError from "./ApiError";
import forSession from "./forSession";
import graphqlFetch from "./graphqlFetch";
import { getToken, SESSION_EXPIRED_EVENT, setToken } from "./tokenStorage";

/**
 * Makes fetch answer once with a JSON body.
 * @param {Object} body what the API answers
 * @param {number} [status] the HTTP status
 */
const answer = (body, status = 200) =>
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })),
  );

describe("graphqlFetch", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends the query, the variables and the token; returns data", async () => {
    setToken("abc");
    answer({ data: { event: { id: 5 } } });

    await expect(
      graphqlFetch("query { event(id: 5) { id } }", { id: 5 }),
    ).resolves.toEqual({
      event: { id: 5 },
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/graphql$/);
    expect(init.headers.Authorization).toBe("Bearer abc");
    expect(JSON.parse(init.body)).toEqual({
      query: "query { event(id: 5) { id } }",
      variables: { id: 5 },
    });
  });

  it("no token: no Authorization header (a visitor)", async () => {
    answer({ data: {} });
    await graphqlFetch("{ events { total } }");
    expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("GraphQL errors become an ApiError with the message and extensions.code", async () => {
    answer({
      errors: [
        { message: "This event is sold out", extensions: { code: "CONFLICT" } },
      ],
    });
    const error = await graphqlFetch("mutation { x }").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      message: "This event is sold out",
      code: "CONFLICT",
    });
  });

  it("the server cannot be reached: a clear message, no code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    await expect(graphqlFetch("{ me { id } }")).rejects.toMatchObject({
      message: "Cannot reach the server. Is the API running?",
      code: null,
    });
  });

  it("UNAUTHENTICATED with the saved token: removes it and fires the session-expired event", async () => {
    setToken("expired-token");
    const expired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    answer({
      errors: [
        {
          message: "Your session has expired",
          extensions: { code: "UNAUTHENTICATED" },
        },
      ],
    });

    await expect(graphqlFetch("{ me { id } }")).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });

    expect(getToken()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  });

  it("a late UNAUTHENTICATED for an OLD token never ends the new session", async () => {
    setToken("old");
    let release;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((resolve) => (release = resolve))),
    );
    const running = graphqlFetch("{ me { id } }");
    setToken("new"); // the user logged in again meanwhile
    release(
      new Response(
        JSON.stringify({
          errors: [{ message: "x", extensions: { code: "UNAUTHENTICATED" } }],
        }),
      ),
    );

    await expect(running).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(getToken()).toBe("new");
  });
});

describe("forSession", () => {
  beforeEach(() => localStorage.clear());

  it("passes the answer on while the session is the same", async () => {
    setToken("t1");
    await expect(forSession(() => Promise.resolve(42))).resolves.toBe(42);
  });

  it("drops an answer that arrives after the user changed", async () => {
    setToken("t1");
    const request = () =>
      new Promise((resolve) => {
        setToken("t2"); // another user logged in while waiting
        resolve("data of t1");
      });
    await expect(forSession(request)).rejects.toThrow("The session ended");
  });
});
