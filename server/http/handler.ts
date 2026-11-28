import { ApiError } from "@/server/http/errors";
import { fail } from "@/server/http/response";
import { unstable_rethrow } from "next/navigation";
import { invalidateData, type DataScope } from "@/server/cache/data";
import "server-only";

export function withHandler<Context>(handler: (req: Request, ctx: Context) => Promise<Response>, invalidates: DataScope[] = []) {
    return async (request: Request, context: Context): Promise<Response> => {
        try {
            const response = await handler(request, context);
            if (response.ok && invalidates.length) await invalidateData(...invalidates);
            return response;
        } catch (error) {
            unstable_rethrow(error);
            if (error instanceof ApiError) {
                return fail(error.code, error.message, error.status);
            }
            console.error(error);
            return fail("INTERNAL_ERROR", "เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่อีกครั้ง", 500);
        }
    };
}
