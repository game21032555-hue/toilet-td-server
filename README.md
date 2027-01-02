# Toilet TD Multiplayer Server V7

ของใหม่จาก V6
- บูสต์ 🍀 Clover ทั้งเซิร์ฟเวอร์ (ส่งและเก็บไว้ให้ผู้เล่นที่เข้าใหม่ด้วย)
- ไม่ต้องตั้งค่า Environment เพิ่ม

## ตัวแปรใน Render (เหมือน V6)
- DEV_PASSWORD รหัสแอดมิน
- CHICKEN_EVENT_HOURS / CHICKEN_EVENT_END (อีเว้นไก่ถูกแทนด้วยร้านค้า Clover แล้ว ตัวแปรนี้ไม่มีผลกับเกมแล้ว)
- ENDLESS_WAIT_MS ค่าเริ่มต้น 300000 (5 นาที)

## อัปเดตบน Render
1. แทนที่ server.js และ package.json ใน repo ด้วยของ V7
2. Render จะ deploy ใหม่ให้อัตโนมัติ
3. ตรวจที่ /health ต้องได้ "v":7

หมายเหตุ: บอร์ดเอนเรท จำนวน Exist และลำดับ (#N) เก็บในหน่วยความจำ รีสตาร์ทแล้วจะเริ่มใหม่
