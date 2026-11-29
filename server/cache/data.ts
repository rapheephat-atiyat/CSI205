import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { hasRedisCache, redisNamespace, tryRedis } from "./redis";

export type DataScope = "events" | "faq" | "orders" | "users" | "stores" | "wallet" | "pricing" | "activity" | `account-orders:${string}`;

export function accountOrderScope(userId: string): DataScope {
    return `account-orders:${createHash("sha256").update(userId).digest("hex")}`;
}

function namespace() {
    // A shared hash slot lets an invalidation update several revisions atomically.
    return `{${redisNamespace()}:data:v1}`;
}

function revisionKey(scope: DataScope) {
    return `${namespace()}:revision:${scope}`;
}

const readCurrentValue = `
    local versions = {}
    local minimumTtl = tonumber(ARGV[2])
    local revisionTtl = math.max(300, minimumTtl + 300)
    for index = 2, #KEYS do
        local key = KEYS[index]
        local version = redis.call('GET', key)
        if not version then
            version = ARGV[1]
            redis.call('SET', key, version, 'EX', revisionTtl)
        elseif redis.call('TTL', key) < minimumTtl then
            redis.call('EXPIRE', key, revisionTtl)
        end
        versions[index - 1] = version
    end
    local revision = table.concat(versions, ':')
    local prefix = revision .. '|'
    local value = redis.call('GET', KEYS[1])
    if value and string.sub(value, 1, #prefix) == prefix then
        return {revision, string.sub(value, #prefix + 1)}
    end
    if value then redis.call('DEL', KEYS[1]) end
    return {revision}
`;

const replaceRevisions = `
    for _, key in ipairs(KEYS) do
        redis.call('SET', key, ARGV[1], 'EX', 300)
    end
`;

const writeCurrentValue = `
    local versions = redis.call('MGET', unpack(KEYS, 2))
    for _, version in ipairs(versions) do
        if not version then return end
    end
    if table.concat(versions, ':') == ARGV[1] then
        return redis.call('SET', KEYS[1], ARGV[1] .. '|' .. ARGV[2], 'EX', ARGV[3])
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

    const hash = encryptionKey ? createHmac("sha256", encryptionKey) : createHash("sha256");
    const digest = hash.update(JSON.stringify([identity, policy.scopes])).digest("hex");
    const key = `${namespace()}:${policy.public ? "public" : "private"}:${digest}`;
    const keys = [key, ...policy.scopes.map(revisionKey)];
    const entry = await tryRedis((redis) => redis.eval(
        readCurrentValue, keys.length, ...keys, randomUUID(), policy.ttl + 60,
    ) as Promise<[string, string?]>);
    if (!entry) return load();

    const [revision, cached] = entry;
    const versionedKey = `${key}:${revision}`;
    if (cached !== undefined) {
        try {
            return decode<T>(cached, versionedKey, encryptionKey);
        } catch { /* Replace unreadable entries, including entries from an old secret. */ }
    }

    const inFlight = pending.get(versionedKey);
    if (inFlight) return inFlight as Promise<T>;
    const fresh = load().then(async (value) => {
        const payload = encode(value, versionedKey, encryptionKey);
        if (Buffer.byteLength(payload) <= maxBytes) {
            await tryRedis((redis) => redis.eval(writeCurrentValue, keys.length, ...keys, revision, payload, policy.ttl));
        }
        return value;
    });
    pending.set(versionedKey, fresh);
    try {
        return await fresh;
    } finally {
        pending.delete(versionedKey);
    }
}
