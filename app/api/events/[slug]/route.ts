import { withHandler } from "@/server/http/handler";
import { success } from "@/server/http/response";
import { getPublicEvent } from "@/server/cache/public-content";

export const GET = withHandler(async (req, { params }: { params: Promise<{ slug: string }> }) => {
    const { slug } = await params;
    const response = success(await getPublicEvent(slug));
    response.headers.set("Cache-Control", "no-store");
    return response;
})
