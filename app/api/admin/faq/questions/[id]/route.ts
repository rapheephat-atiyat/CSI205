import { readDataCache } from "@/server/cache/data";
import type { UpdateFaqQuestionInput } from "@/lib/api-types";
import { requireAdmin } from "@/server/auth/permission";
import { withHandler } from "@/server/http/handler";
import { readJson } from "@/server/http/request";
import { privateSuccess as success } from "@/server/http/response";
import { deleteFaqQuestion, getFaqQuestion, updateFaqQuestion } from "@/server/services/faq.service";
import { invalidatePublicFaq } from "@/server/cache/tags";

type Context = { params: Promise<{ id: string }> };

export const GET = withHandler(async (request, { params }: Context) => {
    await requireAdmin(request);
    const { id } = await params;
    return success(await readDataCache({ scopes: ["faq"], ttl: 30 }, ["faq-question", id], () => getFaqQuestion(id)));
});

export const PATCH = withHandler(async (request, { params }: Context) => {
    await requireAdmin(request);
    const { id } = await params;
    const input = await readJson<UpdateFaqQuestionInput>(request);
    const question = await updateFaqQuestion(id, input);
    await invalidatePublicFaq();
    return success(question);
}, ["faq"]);

export const DELETE = withHandler(async (request, { params }: Context) => {
    await requireAdmin(request);
    const { id } = await params;
    const result = await deleteFaqQuestion(id);
    await invalidatePublicFaq();
    return success(result);
}, ["faq"]);
