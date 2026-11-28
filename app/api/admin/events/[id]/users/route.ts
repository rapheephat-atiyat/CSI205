import { readDataCache } from "@/server/cache/data";
import { PERMISSIONS } from "@/lib/permissions";
import { authorizeAdminEvent } from "@/server/auth/admin-event";
import { withHandler } from "@/server/http/handler";
import { privateSuccess } from "@/server/http/response";
import { listAdminUsers } from "@/server/services/admin-event.service";
type Context = { params: Promise<{ id: string }> };
export const GET = withHandler(async (req, { params }: Context) => {
    const { id } = await authorizeAdminEvent(req, params, PERMISSIONS.PERMISSION_MANAGE);
    const query = new URL(req.url).searchParams.get("query") ?? "";
    if (query.trim()) return privateSuccess(await listAdminUsers(id, query));
    return privateSuccess(await readDataCache({ scopes: ["users", "stores"], ttl: 15 }, ["event-users", id], () => listAdminUsers(id, query)));
});

