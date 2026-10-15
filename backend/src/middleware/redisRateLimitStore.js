/**
 * Keeps rate-limit counts in Redis (C35), so every API server counts the
 * same requests. Used when REDIS_URL is set (see rateLimit.js); without it
 * each server counts in its own memory, which is right for one server.
 *
 * Works with any client that has `sendCommand(args)` and `isReady` (the
 * `redis` package, or a fake in tests). While Redis is not reachable the
 * counts fall back to this server's memory (with a warning at most once a
 * minute), so limits still apply and a Redis outage never takes the shop down.
 */
const { MemoryStore } = require("express-rate-limit");

// One round trip: count the hit, start the window on the first one, and
// return the count with the time left in the window.
const INCREMENT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) ttl = tonumber(ARGV[1]) end
return { hits, ttl }
`;

class RedisRateLimitStore {
  /** @param {{ client: { sendCommand: (args: string[]) => Promise<any>, isReady: boolean }, prefix: string }} options */
  constructor({ client, prefix }) {
    this.client = client;
    this.prefix = prefix;
    // Counts live in Redis, not in this process.
    this.localKeys = false;
    this.fallback = new MemoryStore();
    this.lastWarning = 0;
  }

  init(options) {
    this.windowMs = options.windowMs;
    this.fallback.init(options);
  }

  /** Runs a Redis call, or the same call on the memory store when Redis is down. */
  async run(method, key, redisCall) {
    if (this.client.isReady) {
      try {
        return await redisCall();
      } catch (error) {
        this.warn(error);
      }
    } else {
      this.warn(new Error("not connected"));
    }
    return this.fallback[method](key);
  }

  warn(error) {
    if (Date.now() - this.lastWarning < 60 * 1000) return;
    this.lastWarning = Date.now();
    console.warn(`[rate limit] Redis unavailable (${error.message}); counting in this server's memory for now`);
  }

  send(args) {
    return this.client.sendCommand(args);
  }

  key(key) {
    return `${this.prefix}${key}`;
  }

  get(key) {
    return this.run("get", key, async () => {
      const [hits, ttl] = await Promise.all([this.send(["GET", this.key(key)]), this.send(["PTTL", this.key(key)])]);
      if (hits === null || hits === undefined) return undefined;
      return { totalHits: Number(hits), resetTime: new Date(Date.now() + Math.max(Number(ttl), 0)) };
    });
  }

  increment(key) {
    return this.run("increment", key, async () => {
      const [hits, ttl] = await this.send(["EVAL", INCREMENT, "1", this.key(key), String(this.windowMs)]);
      return { totalHits: Number(hits), resetTime: new Date(Date.now() + Number(ttl)) };
    });
  }

  decrement(key) {
    return this.run("decrement", key, () => this.send(["DECR", this.key(key)]));
  }

  resetKey(key) {
    return this.run("resetKey", key, () => this.send(["DEL", this.key(key)]));
  }

  shutdown() {
    this.fallback.shutdown();
  }
}

module.exports = { RedisRateLimitStore, INCREMENT };
