import "server-only";
import { revalidateTag } from "next/cache";
import { getEvents } from "@/server/services/event.service";
import { getPublishedFaq } from "@/server/services/faq.service";
import { refreshPublicCache } from "./redis";

export const PUBLIC_EVENTS_TAG = "public-events";
export const PUBLIC_FAQ_TAG = "public-faq";

export async function invalidatePublicEvents() {
    revalidateTag(PUBLIC_EVENTS_TAG, { expire: 0 });
    await refreshPublicCache(PUBLIC_EVENTS_TAG, getEvents);
}

export async function invalidatePublicFaq() {
    revalidateTag(PUBLIC_FAQ_TAG, { expire: 0 });
    await refreshPublicCache(PUBLIC_FAQ_TAG, getPublishedFaq);
}
