import "server-only";
import { revalidateTag } from "next/cache";
import { invalidateRedisCache } from "./redis";

export const PUBLIC_EVENTS_TAG = "public-events";
export const PUBLIC_FAQ_TAG = "public-faq";

export async function invalidatePublicEvents() {
    revalidateTag(PUBLIC_EVENTS_TAG, { expire: 0 });
    await invalidateRedisCache(PUBLIC_EVENTS_TAG);
}

export async function invalidatePublicFaq() {
    revalidateTag(PUBLIC_FAQ_TAG, { expire: 0 });
    await invalidateRedisCache(PUBLIC_FAQ_TAG);
}
