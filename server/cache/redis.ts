import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { Redis } from "ioredis";

const PUBLIC_CACHE_TTL_SECONDS = 24 * 60 * 60;
const INVALIDATION_TTL_SECONDS = 300;
const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;

const redisGlobal = globalThis as typeof globalThis & {
    tuatuaRedis?: { client: Redis; connecting: Promise<unknown> };
};

export function hasRedisCache() {
    return Boolean(process.env.REDIS_URL?.trim());
}

async function getRedis() {
    const url = process.env.REDIS_URL?.trim();
    if (!url) return null;

    if (!redisGlobal.tuatuaRedis) {
        const client = new Redis(url, {
            lazyConnect: true,
            connectTimeout: 400,
            commandTimeout: 250,
            enableReadyCheck: false,
            enableOfflineQueue: false,
            autoResendUnfulfilledCommands: false,
            maxRetriesPerRequest: 0,
            retryStrategy: (attempt) => Math.min(500 * attempt, 5000),
        });
        client.on("error", () => undefined);
        const connecting = Promise.race([
            client.connect().catch(() => undefined),
            setTimeout(400, undefined, { ref: false }),
        ]);
        redisGlobal.tuatuaRedis = { client, connecting };
    }

    const { client, connecting } = redisGlobal.tuatuaRedis;
    await connecting;
    return client.status === "ready" ? client : null;
}

export function redisNamespace() {
    return process.env.REDIS_CACHE_PREFIX?.trim() || `tuatua:${process.env.VERCEL_ENV ?? process.env.NODE_ENV}`;
}

function cacheKey(tag: string) {
    return `${redisNamespace()}:public:v1:${tag}`;
}

let warned = false;

export async function tryRedis<T>(command: (redis: Redis) => Promise<T>): Promise<T | undefined> {
    try {
        const redis = await getRedis();
        if (!redis) throw new Error("Redis unavailable");
        const result = await command(redis);
        warned = false;
        return result;
    } catch {
        if (!warned) console.warn("Redis cache unavailable. Reading from PostgreSQL when needed.");
        warned = true;
        return undefined;
    }
}

// The value doubles as a version. An admin edit replaces it with a unique
// marker so a slow read that started before the edit cannot refill stale data.
const writeIfUnchanged = `
    if (redis.call('GET', KEYS[1]) or '') == ARGV[1] then
        return redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
    end
`;

const pendingReads = new Map<string, { previous: string | null; result: Promise<unknown[]> }>();

export async function readPublicCache<T>(tag: string, read: () => Promise<T[]>): Promise<T[]> {
    const key = cacheKey(tag);
    const cached = await tryRedis((redis) => redis.get(key));
    if (cached === undefined) return read();

    if (cached?.startsWith("[")) {
        try {
            const parsed: unknown = JSON.parse(cached);
            if (Array.isArray(parsed)) return parsed as T[];
        } catch { /* Refill invalid data from PostgreSQL. */ }
    }

    const pending = pendingReads.get(key);
    if (pending?.previous === cached) return pending.result as Promise<T[]>;

    const result = read().then(async (data) => {
        const payload = JSON.stringify(data);
        if (Buffer.byteLength(payload) <= MAX_PAYLOAD_BYTES) {
            await tryRedis((redis) => redis.eval(writeIfUnchanged, 1, key, cached ?? "", payload, PUBLIC_CACHE_TTL_SECONDS));
        }
        return data;
    });
    pendingReads.set(key, { previous: cached, result });
    try {
        return await result;
    } finally {
        if (pendingReads.get(key)?.result === result) pendingReads.delete(key);
    }
}

export async function refreshPublicCache<T>(tag: string, read: () => Promise<T[]>) {
    if (!hasRedisCache()) return;

    const invalidated = await tryRedis((redis) => redis.set(cacheKey(tag), `!${randomUUID()}`, "EX", INVALIDATION_TTL_SECONDS));
    if (!invalidated) return;

    try {
        await readPublicCache(tag, read);
    } catch {
        console.warn(`Could not rebuild ${tag} cache. The next read will retry.`);
    }
}
