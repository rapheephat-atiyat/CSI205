This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Redis cache

เริ่ม Redis บนเครื่องด้วย Docker Compose แล้วตั้ง `REDIS_URL=redis://127.0.0.1:6380` ใน `.env.local` ก่อนเปิด `npm run dev`

```bash
docker compose -f compose.redis.yaml up -d --wait
docker compose -f compose.redis.yaml exec redis redis-cli ping
```

| ข้อมูลที่แสดง | TTL |
| --- | --- |
| รายการอีเวนต์สาธารณะและ FAQ ที่เผยแพร่ | 60 วินาที |
| รายละเอียดอีเวนต์บนหน้าสาธารณะ | 15 วินาที |
| บัตร คำสั่งซื้อ และกระเป๋าโทเคนของบัญชี | 15 วินาที |
| ร้านค้าและยอดขายของ Vendor | 15 วินาที |
| ภาพรวมและรายชื่อผู้เข้าร่วมสำหรับ Staff | 10 วินาที |
| แผง Admin เช่น อีเวนต์ ประเภทบัตร ของที่ระลึก คำสั่งซื้อ ผู้ใช้ FAQ กิจกรรมและรายงาน | 15–30 วินาที |
| อัตราแลกโทเคนที่ใช้แสดง | 30 วินาที |

ระบบล้างแคชตามกลุ่มข้อมูลหลังการเปลี่ยนแปลงสำเร็จ เช่น ซื้อบัตร อนุมัติหรือยกเลิกคำสั่งซื้อ เช็กอิน แก้บทบาท เติมโทเคน และขายสินค้า หาก Redis ขัดข้อง แอปอ่านจาก PostgreSQL และรายการแคชที่ล้างไม่สำเร็จจะหมดอายุตาม TTL เมื่อไม่มี `REDIS_URL` หน้ารายการอีเวนต์และ FAQ ยังใช้ Next.js Cache เดิม

แคชส่วนตัวอยู่ฝั่งเซิร์ฟเวอร์และเข้ารหัสด้วยคีย์ที่สร้างจาก `BETTER_AUTH_SECRET` คำขอตรวจ session สิทธิ์ และขอบเขตบัญชี งาน หรือร้านก่อนใช้แคช API ส่วนตัวส่ง `Cache-Control: private, no-store` การค้นหาแบบข้อความ โปรไฟล์ หลักฐานชำระเงิน และการตรวจราคา โควตา ยอดเงิน หรือ QR ระหว่างทำธุรกรรมอ่าน PostgreSQL ทุกครั้ง

แคช Staff ใช้กับ `/api/staff/overview` และ `/api/staff/attendees` ส่วนหน้าที่อ่านข้อมูลตัวอย่างในเบราว์เซอร์ยังไม่มีการอ่าน Redis

บน Vercel ให้เชื่อม Redis จาก Marketplace หรือใช้ Redis ที่มีอยู่ แล้วตั้ง `REDIS_URL` เป็น URL แบบ TCP/TLS ของผู้ให้บริการ เช่น `rediss://…` ใน Environment Variables ของโปรเจกต์ เลือก Redis ในภูมิภาคเดียวกับฟังก์ชัน และแยกฐาน Redis ของ Preview ออกจาก Production เมื่อทำได้ หากต้องใช้ฐานร่วมกัน ให้ตั้ง `REDIS_CACHE_PREFIX` คนละค่าตามสภาพแวดล้อมหรือฐานข้อมูลที่แคช URL และตัวแปรเหล่านี้ใช้ฝั่งเซิร์ฟเวอร์

ทดสอบการอ่านและล้างแคชด้วย `npm run test:faq` และ `npm run test:admin` โดยตั้ง `TEST_REDIS_URL=redis://127.0.0.1:6380` และให้ `TEST_DATABASE` ชี้ PostgreSQL บน localhost พร้อมชื่อฐานทดสอบที่ยังไม่มี เช่น `tuatua_faq_api_test_a1b2c3d4` หรือ `tuatua_admin_api_test_a1b2c3d4` ตามคำสั่งที่รัน

## FAQ seed

ตั้ง `DATABASE` ใน `.env` ให้ชี้ฐานข้อมูลที่ต้องการ แล้วรัน:

```bash
npm run migration:run
npm run db:seed:faq
```

เพิ่ม 4 หมวดและ 12 คำถามภาษาไทยพร้อมไอคอน Lucide และเผยแพร่รายการใหม่บน `/faq`
รันซ้ำได้ โดยข้ามหมวดชื่อเดิมและคำถามชื่อเดิมภายในหมวดนั้น รักษาคำตอบและสถานะที่แอดมินแก้ไว้
คำสั่งนี้เพิ่มเฉพาะ FAQ ส่วน `npm run db:seed` จะรวม FAQ กับข้อมูลตัวอย่างส่วนอื่นด้วย

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

1. Import this repository in Vercel with the **Next.js** framework preset and the repository root as the Root Directory.
2. Set the Production Branch to `main`. Use Preview deployments to test changes from `dev` and feature branches.
3. Set server-side Environment Variables using `.env.example` as a reference. Use a PostgreSQL connection URL for `DATABASE`, the deployment origin for `BETTER_AUTH_URL`, and a generated `BETTER_AUTH_SECRET`. If you set `APP_URL`, use the same origin. Set `PROMPTPAY_PHONE` for paid checkout and use your managed Redis URL for `REDIS_URL`.
4. Configure Preview with its own environment values, including an auth origin that matches the preview URL you use for testing.

See the [Next.js guide on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs) and [Vercel environment variables](https://vercel.com/docs/environment-variables).
