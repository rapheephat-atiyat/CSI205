import type { EventInput } from "@/lib/api-types";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/auth/permission";
import { withHandler } from "@/server/http/handler";
import { readJson } from "@/server/http/request";
import { privateSuccess as success } from "@/server/http/response";
import { getEventById, setEventArchived, updateEvent } from "@/server/services/event.service";
import { invalidatePublicEvents } from "@/server/cache/tags";

type Context = { params: Promise<{ id: string }> };

export const GET = withHandler(async (req, { params }: Context) => {
    const { id } = await params;
    await requirePermission(req, PERMISSIONS.EVENT_UPDATE, { eventId: id });
    return success(await getEventById(id));
});

export const DELETE = withHandler(async (req, { params }: Context) => {
    const { id } = await params;
    const actor = await requirePermission(req, PERMISSIONS.EVENT_CREATE);
    const result = await setEventArchived(id, true, actor.id);
    await invalidatePublicEvents();
    return success(result);
});

export const PATCH = withHandler(async (req, { params }: Context) => {
    const { id } = await params;
    const actor = await requirePermission(req, PERMISSIONS.EVENT_UPDATE, { eventId: id });
    const input = await readJson<Partial<EventInput>>(req);
    const event = await updateEvent(id, input, actor.id);
    await invalidatePublicEvents();
    return success(event);
});
