import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { hasRedisCache, redisNamespace, tryRedis } from "./redis";

export type DataScope = "events" | "faq" | "orders" | "users" | "stores" | "wallet" | "pricing" | "activity";

function namespace() {
    // A shared hash slot lets an invalidation update several revisions atomically.
    return `{${redisNamespace()}:data:v1}`;
}

function revisionKey(scope: DataScope) {
    return `${namespace()}:revision:${scope}`;
}

const readRevisions = `
    local versions = {}
    for index, key in ipairs(KEYS) do
        local version = redis.call('GET', key)
        if not version then
            version = ARGV[1]
            redis.call('SET', key, version, 'EX', 300)
        end
        versions[index] = version
    end
    return versions
`;

const replaceRevisions = `
    for _, key in ipairs(KEYS) do
        redis.call('SET', key, ARGV[1], 'EX', 300)
    end
`;

export async function invalidateData(...scopes: DataScope[]) {
    if (!scopes.length || !hasRedisCache()) return;
    const version = randomUUID();
    await tryRedis((redis) => redis.eval(replaceRevisions, scopes.length, ...scopes.map(revisionKey), version));
}

type CachePolicy = { scopes: readonly [DataScope, ...DataScope[]]; ttl: number; public?: true };
const pending = new Map<string, Promise<unknown>>();
const maxBytes = 4 * 1024 * 1024;

function encode(value: unknown, key: string, encryptionKey: Buffer | undefined) {
    const json = JSON.stringify(value);
    if (!encryptionKey) return json;
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
    cipher.setAAD(Buffer.from(key));
    const encrypted = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

function decode<T>(payload: string, key: string, encryptionKey: Buffer | undefined): T {
    if (!encryptionKey) return JSON.parse(payload) as T;
    const bytes = Buffer.from(payload, "base64");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(key));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")) as T;
}

// Call with read-only DTOs after a fresh authorization check. Include the owner,
// event, or store in the key whenever it limits what the caller may see.
export async function readDataCache<T>(policy: CachePolicy, parts: readonly unknown[], load: () => Promise<T>): Promise<T> {
    if (!hasRedisCache()) return load();
    const secret = policy.public ? undefined : process.env.BETTER_AUTH_SECRET;
    if (!policy.public && !secret) return load();
    const encryptionKey = secret ? createHmac("sha256", secret).update("tuatua:redis-data:v1").digest() : undefined;
    const identity = JSON.stringify(parts);
    if (Buffer.byteLength(identity) > 1024) return load();

    const revisions = await tryRedis((redis) => redis.eval(
        readRevisions, policy.scopes.length, ...policy.scopes.map(revisionKey), randomUUID(),
    ) as Promise<string[]>);
    if (!revisions) return load();

    const hash = encryptionKey ? createHmac("sha256", encryptionKey) : createHash("sha256");
    const digest = hash.update(JSON.stringify([identity, policy.scopes, revisions])).digest("hex");
    const key = `${namespace()}:${policy.public ? "public" : "private"}:${digest}`;
    const cached = await tryRedis((redis) => redis.get(key));
    if (cached === undefined) return load();
    if (cached !== null) {
        try {
            return decode<T>(cached, key, encryptionKey);
        } catch { /* Replace unreadable entries, including entries from an old secret. */ }
    }

    const inFlight = pending.get(key);
    if (inFlight) return inFlight as Promise<T>;
    const fresh = load().then(async (value) => {
        const payload = encode(value, key, encryptionKey);
        if (Buffer.byteLength(payload) <= maxBytes) {
            await tryRedis((redis) => redis.set(key, payload, "EX", policy.ttl));
        }
        return value;
    });
    pending.set(key, fresh);
    try {
        return await fresh;
    } finally {
        pending.delete(key);
    }
}
