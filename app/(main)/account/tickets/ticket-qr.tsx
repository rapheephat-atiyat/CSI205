"use client";

import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

const qrOptions = { width: 320, margin: 4 };

export function TicketQrImage({ token, ticketCode }: { token: string; ticketCode: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        let active = true;
        const drawQr = () => {
            void import("qrcode").then(({ toCanvas }) => {
                if (active) return toCanvas(canvas, token, qrOptions);
            }).catch(() => {
                if (active) setFailed(true);
            });
        };

        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            drawQr();
        }, { rootMargin: "200px" });
        observer.observe(canvas);

        return () => {
            active = false;
            observer.disconnect();
        };
    }, [token]);

    if (failed) return <p className="px-4 text-center text-xs text-muted-foreground">แสดง QR ไม่สำเร็จ ลองบันทึก QR ด้านล่าง</p>;
    return <canvas ref={canvasRef} role="img" aria-label={`QR เข้างานสำหรับบัตร ${ticketCode}`} width={320} height={320} className="size-full" />;
}

export function TicketQrDownload({ token, ticketCode }: { token: string; ticketCode: string }) {
    const [pending, startTransition] = useTransition();

    return <Button variant="outline" disabled={pending} className="mt-auto h-10 w-full" onClick={() => {
        startTransition(async () => {
            try {
                const { toDataURL } = await import("qrcode");
                const link = document.createElement("a");
                link.href = await toDataURL(token, qrOptions);
                link.download = `${ticketCode}.png`;
                document.body.append(link);
                link.click();
                link.remove();
            } catch {
                toast.error("บันทึก QR ไม่สำเร็จ กรุณาลองอีกครั้ง");
            }
        });
    }}>{pending ? "กำลังบันทึก QR" : "บันทึก QR"}</Button>;
}
