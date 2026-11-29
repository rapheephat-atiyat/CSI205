import type { CreateOrderInput } from "@/lib/api-types";
import { requireAccountOwner, requireUser } from "@/server/auth/current-user";
import { withHandler } from "@/server/http/handler";
import { readJson } from "@/server/http/request";
import { privateSuccess as success } from "@/server/http/response";
import { createOrder, getMyOrders } from "@/server/services/order.service";

export const GET = withHandler(async (req) => {
    return success(await getMyOrders(await requireAccountOwner(req)));
});

export const POST = withHandler(async (req) => {
    const user = await requireUser(req);
    const input = await readJson<CreateOrderInput>(req);
    return success(await createOrder(user.id, input), 201);
});
