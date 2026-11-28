import { readDataCache } from "@/server/cache/data";
import { PERMISSIONS } from "@/lib/permissions";
import { authorizeAdminEvent } from "@/server/auth/admin-event";
import { withHandler } from "@/server/http/handler";
import { privateSuccess } from "@/server/http/response";
import { getAdminActivities } from "@/server/services/admin-event.service";
type Context = { params: Promise<{ id: string }> };
export const GET = withHandler(async (req, { params }: Context) => {
    const { id } = await authorizeAdminEvent(req, params, PERMISSIONS.REPORT_READ);
    return privateSuccess(await readDataCache({ scopes: ["activity", "users"], ttl: 15 }, ["event-activities", id], () => getAdminActivities(id)));
});

