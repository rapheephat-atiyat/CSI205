import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getEvents } from "@/server/services/event.service";
import { getPublishedFaq } from "@/server/services/faq.service";
import { hasRedisCache, readPublicCache } from "./redis";
import { PUBLIC_EVENTS_TAG, PUBLIC_FAQ_TAG } from "./tags";

// Cache only public display data. Checkout, permissions and balances stay fresh.
export async function getPublicEvents() {
    return hasRedisCache() ? readPublicCache(PUBLIC_EVENTS_TAG, getEvents) : getNextCachedEvents();
}

export async function getPublicFaq() {
    return hasRedisCache() ? readPublicCache(PUBLIC_FAQ_TAG, getPublishedFaq) : getNextCachedFaq();
}

async function getNextCachedEvents() {
    "use cache";
    cacheLife({ stale: 60, revalidate: 60, expire: 300 });
    cacheTag(PUBLIC_EVENTS_TAG);
    return getEvents();
}

async function getNextCachedFaq() {
    "use cache";
    cacheLife({ stale: 60, revalidate: 60, expire: 300 });
    cacheTag(PUBLIC_FAQ_TAG);
    return getPublishedFaq();
}
