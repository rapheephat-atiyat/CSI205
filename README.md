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

Redis เก็บรายการอีเวนต์สาธารณะและ FAQ ที่เผยแพร่ไว้ 60 วินาที หน้า Home, งานทั้งหมด และ FAQ ใช้ข้อมูลชุดเดียวกับ API แอดมินบันทึกแล้วระบบล้างแคชรายการที่เกี่ยวข้อง เมื่อ Redis ขัดข้อง ระบบอ่าน PostgreSQL และรายการที่ล้างไม่สำเร็จจะหมดอายุตาม TTL ถ้าไม่ตั้ง `REDIS_URL` ระบบจะใช้ Next.js Cache เดิม

เซสชัน สิทธิ์ ยอดโทเคน คำสั่งซื้อ และข้อมูลที่ใช้จองบัตรยังอ่านจาก PostgreSQL ตามเดิม

บน Vercel ให้เชื่อม Redis จาก Marketplace หรือใช้ Redis ที่มีอยู่ แล้วตั้ง `REDIS_URL` เป็น URL แบบ TCP/TLS ของผู้ให้บริการ เช่น `rediss://…` ใน Environment Variables ของโปรเจกต์ เลือก Redis ในภูมิภาคเดียวกับฟังก์ชัน และแยกฐาน Redis ของ Preview ออกจาก Production เมื่อทำได้ หากต้องใช้ฐานร่วมกัน ให้ตั้ง `REDIS_CACHE_PREFIX` คนละค่าตามสภาพแวดล้อมหรือฐานข้อมูลที่แคช URL และตัวแปรเหล่านี้ใช้ฝั่งเซิร์ฟเวอร์

ทดสอบการใช้ Redis และการล้างแคชผ่าน `npm run test:faq` โดยตั้ง `TEST_DATABASE` เป็น URL ของ PostgreSQL บน localhost ที่ลงท้ายด้วยชื่อฐานว่างที่ยังไม่มี เช่น `/tuatua_faq_api_test_a1b2c3d4` และตั้ง `TEST_REDIS_URL=redis://127.0.0.1:6380`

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

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
