const express = require("express");
const request = require("supertest");

const { limiter } = require("../src/middleware/rateLimit");
const { RedisRateLimitStore } = require("../src/middleware/redisRateLimitStore");

/**
 * A stand-in for Redis: the commands the store sends, kept in memory with
 * expiry, like the real server would run them.
 */
const fakeRedis = () => {
  const data = new Map();
  const live = (key) => {
    const entry = data.get(key);
    if (entry && entry.expiresAt <= Date.now()) data.delete(key);
    return data.get(key);
  };
  const ttl = (key) => (live(key) ? Math.max(0, live(key).expiresAt - Date.now()) : -2);
  const client = {
    isReady: true,
    commands: [],
    async sendCommand(args) {
      client.commands.push(args[0]);
      const [command, ...rest] = args;
      switch (command) {
        case "EVAL": {
          const [, , key, windowMs] = rest;
          const entry = live(key) ?? { value: 0, expiresAt: Date.now() + Number(windowMs) };
          entry.value += 1;
          data.set(key, entry);
          return [entry.value, ttl(key)];
        }
        case "GET":
          return live(rest[0]) ? String(live(rest[0]).value) : null;
        case "PTTL":
          return ttl(rest[0]);
        case "DECR":
          if (live(rest[0])) live(rest[0]).value -= 1;
          return live(rest[0])?.value ?? 0;
        case "DEL":
          return data.delete(rest[0]) ? 1 : 0;
        default:
          throw new Error(`Unknown command ${command}`);
      }
    },
  };
  return client;
};

const appWith = (client, limit = 2) => {
  const app = express();
  app.use(limiter({ name: "test", limit, message: "Slow down", client, skip: () => false }));
  app.get("/", (req, res) => res.json({ ok: true }));
  return app;
};

describe("rate limits in Redis (C35)", () => {
  it("counts every server's requests in the shared store and blocks over the limit", async () => {
    const client = fakeRedis();
    // Two "servers" sharing one Redis.
    const first = appWith(client);
    const second = appWith(client);

    expect((await request(first).get("/")).status).toBe(200);
    expect((await request(second).get("/")).status).toBe(200);
    const third = await request(first).get("/");

    expect(third.status).toBe(429);
    expect(third.body).toEqual({ success: false, message: "Slow down" });
    expect(third.headers.ratelimit).toMatch(/limit=2, remaining=0/);
    expect(client.commands.filter((command) => command === "EVAL")).toHaveLength(3);
  });

  it("counts in the server's memory while Redis is down, and never fails a request", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const client = fakeRedis();
    client.isReady = false;
    const app = appWith(client, 1);

    expect((await request(app).get("/")).status).toBe(200);
    expect((await request(app).get("/")).status).toBe(429);
    expect(client.commands).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);

    // A call that fails half-way (connection lost) falls back too.
    const flaky = fakeRedis();
    flaky.sendCommand = async () => {
      throw new Error("Connection lost");
    };
    expect((await request(appWith(flaky, 5)).get("/")).status).toBe(200);
    warn.mockRestore();
  });

  it("keeps each limiter's counts apart and reads, lowers and resets them", async () => {
    const client = fakeRedis();
    const store = new RedisRateLimitStore({ client, prefix: "ws:rl:auth:" });
    store.init({ windowMs: 60000 });

    expect(await store.increment("1.2.3.4")).toMatchObject({ totalHits: 1 });
    expect((await store.increment("1.2.3.4")).totalHits).toBe(2);
    const counted = await store.get("1.2.3.4");
    expect(counted.totalHits).toBe(2);
    expect(counted.resetTime.getTime()).toBeGreaterThan(Date.now() + 50000);

    await store.decrement("1.2.3.4");
    expect((await store.get("1.2.3.4")).totalHits).toBe(1);
    await store.resetKey("1.2.3.4");
    expect(await store.get("1.2.3.4")).toBeUndefined();

    const other = new RedisRateLimitStore({ client, prefix: "ws:rl:global:" });
    other.init({ windowMs: 60000 });
    await store.increment("1.2.3.4");
    expect((await other.increment("1.2.3.4")).totalHits).toBe(1);
  });
});
