import Content from "@/app/(main)/account/orders/client";
import Error from "@/app/(main)/account/orders/error";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAccountUserId } from "@/server/auth/page-user";
import { getEventsByIds } from "@/server/services/event.service";
import { getMyOrders } from "@/server/services/order.service";
import { connection } from "next/server";
import { Suspense } from "react";


type Props = { searchParams: Promise<{ status?: string | string[] }> };

export default function page(props: Props) {
    return (
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
            <OrdersContent {...props} />
        </Suspense>
    );
}

async function OrdersContent({ searchParams }: Props) {
    const { status } = await searchParams;
    await connection();
    const userId = await requireAccountUserId(typeof status === "string" ? `/account/orders?status=${encodeURIComponent(status)}` : "/account/orders");
    const orders = await getMyOrders(userId).catch(() => null);
    if (!orders) return <Error message="โหลดคำสั่งซื้อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" />;
    const events = await getEventsByIds(orders.map((order) => order.eventId)).catch(() => []);
    const history = orders.map(({ id, orderNo, eventId, status, hasPaymentSlip, attendanceDate, createdAt, total, tickets, souvenirItems, deliveryMethod, shipping }) => ({
        id, orderNo, eventId, status, hasPaymentSlip, attendanceDate, createdAt, total, souvenirItems, deliveryMethod,
        tickets: tickets.map(({ id, ticketTypeName, firstName, lastName, unitPrice }) => ({ id, ticketTypeName, firstName, lastName, unitPrice })),
        shipping: shipping ? { recipientName: shipping.recipientName, trackingNumber: shipping.trackingNumber } : null,
    }));
    return <Content orders={history} events={events} />;
}
