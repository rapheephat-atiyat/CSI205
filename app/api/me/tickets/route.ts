import { requireAccountOwner } from "@/server/auth/current-user";
import { withHandler } from "@/server/http/handler";
import { privateSuccess as success } from "@/server/http/response";
import { getMyTickets } from "@/server/services/order.service";

export const GET = withHandler(async (req) => {
    return success(await getMyTickets(await requireAccountOwner(req)));
});
