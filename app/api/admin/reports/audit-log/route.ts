import { readDataCache } from "@/server/cache/data";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/auth/permission";
import { withHandler } from "@/server/http/handler";
import { privateSuccess as success } from "@/server/http/response";
import { getAuditLogs } from "@/server/services/report.service";

export const GET = withHandler(async (req) => {
    await requirePermission(req, PERMISSIONS.REPORT_READ);
    return success(await readDataCache({ scopes: ["wallet"], ttl: 15 }, ["audit-log"], () => getAuditLogs()));
});
