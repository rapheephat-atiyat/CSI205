import { readDataCache } from "@/server/cache/data";
import { requireAdmin } from "@/server/auth/permission";
import { withHandler } from "@/server/http/handler";
import { privateSuccess as success } from "@/server/http/response";
import { getAdminFaq } from "@/server/services/faq.service";

export const GET = withHandler(async (request) => {
    await requireAdmin(request);
    return success(await readDataCache({ scopes: ["faq"], ttl: 30 }, ["admin-faq"], () => getAdminFaq()));
});
