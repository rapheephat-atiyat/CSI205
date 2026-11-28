import { readDataCache } from "@/server/cache/data";
import type { UpdateFaqCategoryInput } from "@/lib/api-types";
import { requireAdmin } from "@/server/auth/permission";
import { withHandler } from "@/server/http/handler";
import { readJson } from "@/server/http/request";
import { privateSuccess as success } from "@/server/http/response";
import { deleteFaqCategory, getFaqCategory, updateFaqCategory } from "@/server/services/faq.service";
import { invalidatePublicFaq } from "@/server/cache/tags";

type Context = { params: Promise<{ id: string }> };

export const GET = withHandler(async (request, { params }: Context) => {
    await requireAdmin(request);
    const { id } = await params;
    return success(await readDataCache({ scopes: ["faq"], ttl: 30 }, ["faq-category", id], () => getFaqCategory(id)));
});

export const PATCH = withHandler(async (request, { params }: Context) => {
    await requireAdmin(request);
    const { id } = await params;
    const input = await readJson<UpdateFaqCategoryInput>(request);
    const category = await updateFaqCategory(id, input);
    await invalidatePublicFaq();
    return success(category);
}, ["faq"]);

export const DELETE = withHandler(async (request, { params }: Context) => {
    await requireAdmin(request);
    const { id } = await params;
    const result = await deleteFaqCategory(id);
    await invalidatePublicFaq();
    return success(result);
}, ["faq"]);
