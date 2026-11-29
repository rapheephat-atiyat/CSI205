import "server-only";
import type { AdminEventSummary, EventArchiveResult, EventDetail, EventInput, EventSessionInput, EventSouvenirItem, EventSummary } from "@/lib/api-types";
import { readDataCache } from "@/server/cache/data";
import { getDatabase } from "@/server/database/database.souce";
import { Events, EventSession, User } from "@/server/database/entities";
import { ApiError } from "@/server/http/errors";
import { hasPermission } from "@/server/auth/permission";
import { PERMISSIONS } from "@/lib/permissions";
import { In, IsNull, type EntityManager, type FindOptionsWhere } from "typeorm";
import { getEventSouvenirs } from "./event-souvenirs";
import { readMoney } from "./money";
import { toEventTicketItem } from "./ticket.service";
import { recordAdminActivity } from "./admin-activity";
import { readUuid } from "@/server/http/validation";

const eventNotFound = () => new ApiError("EVENT_NOT_FOUND", "ไม่พบงานที่ต้องการ", 404);
const eventSummaryFields = {
    id: true, slug: true, title: true, subTitle: true, thumbnail: true,
    venue: true, tags: true, buyAt: true, buyEndAt: true,
} as const;

export async function getEvents(): Promise<EventSummary[]> {
    const db = await getDatabase();
    const events = await db.getRepository(Events).find({
        where: { archivedAt: IsNull() },
        select: eventSummaryFields,
        order: { createdAt: "ASC", buyAt: "ASC" },
    });
    return events.map(toEventSummary);
}

export async function getEventBySlug(slug: string): Promise<EventDetail> {
    const db = await getDatabase();
    return findEventDetail(db.manager, { slug, archivedAt: IsNull() });
}

export async function getEventsByIds(ids: readonly string[]): Promise<Pick<EventSummary, "id" | "slug" | "title">[]> {
    if (!ids.length) return [];
    const eventIds = [...new Set(ids)].sort();
    return readDataCache({ scopes: ["events"], ttl: 24 * 60 * 60 }, ["event-labels", eventIds], async () => {
        const db = await getDatabase();
        const events = await db.getRepository(Events).find({
            where: { id: In(eventIds) },
            select: { id: true, slug: true, title: true },
        });
        return events.map(({ id, slug, title }) => ({ id, slug, title }));
    });
}

export async function listManageableEvents(user: User): Promise<AdminEventSummary[]> {
    const canManageAll = hasPermission(user, PERMISSIONS.EVENT_UPDATE);
    const eventIds = user.userRoles.flatMap((role) => {
        const canEditEvent = role.permissions.some((grant) => grant.permission === PERMISSIONS.EVENT_UPDATE);
        return role.eventId && !role.storeId && canEditEvent ? [role.eventId] : [];
    });

    if (!canManageAll && !eventIds.length) return [];
    return readDataCache({ scopes: ["events"], ttl: 30 }, ["manageable-events", canManageAll ? null : eventIds.sort()], () => readManageableEvents(canManageAll, eventIds));
}

async function readManageableEvents(canManageAll: boolean, eventIds: string[]): Promise<AdminEventSummary[]> {
    const db = await getDatabase();
    const events = await db.getRepository(Events).find({
        where: canManageAll ? {} : { id: In(eventIds) },
        select: { ...eventSummaryFields, archivedAt: true },
        order: canManageAll ? { createdAt: "ASC", buyAt: "ASC" } : { buyAt: "ASC" },
    });
    return events.map(toAdminEventSummary);
}

export async function getEventById(id: string): Promise<EventDetail> {
    readUuid(id, "รหัสงาน");
    const db = await getDatabase();
    return findEventDetail(db.manager, { id });
}

async function findEventDetail(manager: EntityManager, where: FindOptionsWhere<Events>): Promise<EventDetail> {
    const event = await manager.findOne(Events, {
        where,
        relations: { sessions: true, stores: true, tickets: true },
    });
    if (!event) throw eventNotFound();

    const souvenirs = await getEventSouvenirs(manager, event.id);
    return toEventDetail(event, souvenirs);
}

export async function createEvent(input: EventInput, actorId?: string): Promise<EventDetail> {
    checkEventRules(input);
    const eventFields = readEventFields(input);
    if (!eventFields.slug || !eventFields.title) {
        throw new ApiError("VALIDATION_ERROR", "กรุณาระบุชื่อและ slug ของงาน", 422);
    }
    const db = await getDatabase();
    const eventRepo = db.getRepository(Events);
    const existingEvent = await eventRepo.existsBy({ slug: eventFields.slug });
    if (existingEvent) {
        throw new ApiError("EVENT_SLUG_ALREADY_EXISTS", "Slug นี้ถูกใช้งานแล้ว", 409);
    }

    return db.transaction(async (manager) => {
        const event = manager.create(Events, {
            ...eventFields,
            buyAt: new Date(input.buyAt),
            buyEndAt: new Date(input.buyEndAt),
        });
        const savedEvent = await manager.save(event);
        await saveEventSchedule(manager, savedEvent.id, input.sessions);
        await recordAdminActivity(manager, actorId, savedEvent.id, "event.create", savedEvent.id);
        return findEventDetail(manager, { id: savedEvent.id });
    });
}

export async function updateEvent(id: string, input: Partial<EventInput>, actorId?: string): Promise<EventDetail> {
    readUuid(id, "รหัสงาน");
    if (Object.keys(input).length === 0) {
        throw new ApiError("VALIDATION_ERROR", "ไม่มีข้อมูลที่ต้องแก้ไข", 422);
    }
    const db = await getDatabase();
    return db.transaction(async (manager) => {
        const eventRepo = manager.getRepository(Events);
        const event = await eventRepo.findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
        if (!event) throw eventNotFound();

        const buyAt = input.buyAt ?? event.buyAt.toISOString();
        const buyEndAt = input.buyEndAt ?? event.buyEndAt.toISOString();
        checkEventRules({
            buyAt,
            buyEndAt,
            minTicketQTY: input.minTicketQTY ?? event.minTicketQTY,
            maxTicketQTY: input.maxTicketQTY ?? event.maxTicketQTY,
        });

        eventRepo.merge(event, {
            ...readEventFields(input),
            buyAt: new Date(buyAt),
            buyEndAt: new Date(buyEndAt),
        });

        const savedEvent = await eventRepo.save(event);
        await saveEventSchedule(manager, savedEvent.id, input.sessions);
        await recordAdminActivity(manager, actorId, savedEvent.id, "event.update", savedEvent.id);
        return findEventDetail(manager, { id: savedEvent.id });
    });
}

function readEventFields(input: Partial<EventInput>) {
    for (const key of ["title", "slug", "subTitle", "venue"] as const) {
        const value = input[key];
        if (value !== undefined && (typeof value !== "string" || value.length > 255 || ((key === "title" || key === "slug") && !value.trim()))) throw new ApiError("VALIDATION_ERROR", `${key} ไม่ถูกต้อง`, 422);
    }
    if (input.slug !== undefined && (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M}._-]*$/u.test(input.slug) || ["create", "faq"].includes(input.slug))) throw new ApiError("VALIDATION_ERROR", "ชื่อใน URL ไม่ถูกต้องหรือถูกสงวนไว้", 422);
    for (const key of ["description", "banner", "thumbnail"] as const) if (input[key] !== undefined && (typeof input[key] !== "string" || input[key].length > 2_800_000)) throw new ApiError("VALIDATION_ERROR", `${key} ไม่ถูกต้อง`, 422);
    if (input.tags !== undefined && (!Array.isArray(input.tags) || input.tags.length > 50 || input.tags.some((tag) => typeof tag !== "string" || tag.length > 100))) throw new ApiError("VALIDATION_ERROR", "แท็กไม่ถูกต้อง", 422);
    if (input.allowShipping !== undefined && typeof input.allowShipping !== "boolean") throw new ApiError("VALIDATION_ERROR", "การเปิดจัดส่งไม่ถูกต้อง", 422);
    return {
        slug: input.slug,
        title: input.title?.trim(),
        subTitle: input.subTitle,
        banner: input.banner,
        thumbnail: input.thumbnail,
        venue: input.venue,
        description: input.description,
        tags: input.tags?.map((tag) => tag.trim()).filter(Boolean),
        minTicketQTY: input.minTicketQTY,
        maxTicketQTY: input.maxTicketQTY,
        allowShipping: input.allowShipping,
        shippingFee: input.shippingFee === undefined ? undefined : readMoney(input.shippingFee, true).toFixed(2),
    };
}

async function saveEventSchedule(manager: EntityManager, eventId: string, input?: EventSessionInput[]) {
    if (input === undefined) return;
    if (!Array.isArray(input)) throw new ApiError("VALIDATION_ERROR", "กำหนดการต้องเป็นรายการกิจกรรม", 422);

    // ถ้าส่งกำหนดการมา ให้เก็บรอบที่ส่งมาพร้อม ID เดิม และลบรอบที่เอาออกจากรายการ
    const previousSessions = await manager.findBy(EventSession, { eventId });
    const remainingIds = new Set(previousSessions.map((session) => session.id));
    const sessions = [];
    for (const item of input) {
        const title = typeof item?.title === "string" ? item.title.trim() : "";
        if (!title || title.length > 255) throw new ApiError("VALIDATION_ERROR", "กรุณาใส่ชื่อรอบกิจกรรมไม่เกิน 255 ตัวอักษร", 422);
        if (item.id !== undefined && !remainingIds.delete(item.id)) {
            throw new ApiError("VALIDATION_ERROR", "รหัสรอบกิจกรรมซ้ำหรือไม่อยู่ในงานนี้", 422);
        }
        if (item.description != null && typeof item.description !== "string") {
            throw new ApiError("VALIDATION_ERROR", "รายละเอียดรอบกิจกรรมต้องเป็นข้อความ", 422);
        }
        const startsAt = typeof item.startsAt === "string" ? new Date(item.startsAt) : null;
        const endsAt = typeof item.endsAt === "string" ? new Date(item.endsAt) : null;
        const hasTime = item.startsAt != null || item.endsAt != null;
        if (hasTime && (!startsAt || !endsAt || !(startsAt < endsAt))) {
            throw new ApiError("VALIDATION_ERROR", "กรุณาระบุเวลาเริ่มและเวลาสิ้นสุดให้ถูกต้อง", 422);
        }
        sessions.push(manager.create(EventSession, {
            id: item.id,
            eventId,
            title,
            description: item.description?.trim() || null,
            startsAt,
            endsAt,
        }));
    }

    if (remainingIds.size > 0) await manager.delete(EventSession, { eventId, id: In([...remainingIds]) });
    if (sessions.length > 0) await manager.save(sessions);
}

export async function setEventArchived(id: string, archived: boolean, actorId: string): Promise<EventArchiveResult> {
    readUuid(id, "รหัสงาน");
    const db = await getDatabase();
    return db.transaction(async (manager) => {
        const event = await manager.findOne(Events, { where: { id }, lock: { mode: "for_no_key_update" } });
        if (!event) throw eventNotFound();
        if (Boolean(event.archivedAt) !== archived) {
            event.archivedAt = archived ? new Date() : null;
            await manager.update(Events, { id }, { archivedAt: event.archivedAt });
            await recordAdminActivity(manager, actorId, id, archived ? "event.archive" : "event.restore", id, event.title);
        }
        return { id, archivedAt: event.archivedAt?.toISOString() ?? null };
    });
}

export function isEventSelling(event: Pick<EventDetail, "buyAt" | "buyEndAt">) {
    const now = Date.now();
    return now >= Date.parse(event.buyAt) && now < Date.parse(event.buyEndAt);
}

function checkEventRules(input: Pick<EventInput, "buyAt" | "buyEndAt" | "minTicketQTY" | "maxTicketQTY">) {
    const start = Date.parse(input.buyAt);
    const end = Date.parse(input.buyEndAt);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
        throw new ApiError("VALIDATION_ERROR", "วันปิดขายต้องอยู่หลังวันเริ่มขาย", 422);
    }
    if (!Number.isInteger(input.minTicketQTY) || input.minTicketQTY < 1
        || !Number.isInteger(input.maxTicketQTY) || input.minTicketQTY > input.maxTicketQTY) {
        throw new ApiError("VALIDATION_ERROR", "จำนวนบัตรขั้นต่ำต้องไม่มากกว่าจำนวนสูงสุด", 422);
    }
}

function toEventSummary(event: Events): EventSummary {
    return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        subTitle: event.subTitle,
        thumbnail: event.thumbnail,
        venue: event.venue,
        tags: event.tags,
        buyAt: event.buyAt.toISOString(),
        buyEndAt: event.buyEndAt.toISOString(),
    };
}

function toAdminEventSummary(event: Events): AdminEventSummary {
    return { ...toEventSummary(event), archivedAt: event.archivedAt?.toISOString() ?? null };
}

function toEventDetail(event: Events, souvenirs: EventSouvenirItem[]): EventDetail {
    const ticketTypes = (event.tickets ?? []).toSorted((first, second) =>
        first.sortOrder - second.sortOrder || first.id.localeCompare(second.id)
    );
    const sessions = (event.sessions ?? []).toSorted((first, second) => {
        const firstStart = first.startsAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const secondStart = second.startsAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
        return firstStart - secondStart || first.id.localeCompare(second.id);
    });
    return {
        ...toAdminEventSummary(event),
        souvenirs,
        banner: event.banner,
        description: event.description,
        minTicketQTY: event.minTicketQTY,
        maxTicketQTY: event.maxTicketQTY,
        allowShipping: event.allowShipping,
        shippingFee: event.shippingFee,
        sessions: sessions.map((session) => ({
            id: session.id,
            title: session.title,
            description: session.description,
            startsAt: session.startsAt?.toISOString() ?? null,
            endsAt: session.endsAt?.toISOString() ?? null,
        })),
        stores: (event.stores ?? []).map((store) => ({
            id: store.id,
            name: store.name,
            description: store.description,
            thumbnail: store.thumbnail,
        })),
        tickets: ticketTypes.map(toEventTicketItem),
    };
}
