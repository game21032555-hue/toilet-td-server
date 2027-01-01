# Toilet TD Multiplayer Server V4

ของใหม่จาก V3
- เอนเรท (ไม่จำกัดเวฟ): ทุก 100 คนที่ลงเอนเรท เป็น 1 รอบ หลังครบ 5 นาทีจัดอันดับตามเวฟ
  - ทุกคนในรอบได้ Firework Upgrade Titan Camerama
  - อันดับ 1 ได้เพชรเพิ่ม 50,000
  - รางวัลรับด้วยโทเค็นที่เก็บในเครื่อง (`eclaim`)
- ข้อมูลอันดับอยู่ในหน่วยความจำ รีสตาร์ทเซิร์ฟเวอร์แล้วจะหาย

## อัปเดตบน Render (ใช้ URL เดิมได้)
1. แทนที่ server.js และ package.json ใน repo ด้วยของ V4
2. Render จะ deploy ใหม่ให้อัตโนมัติ (หรือกด Manual Deploy)
3. ตรวจที่ https://<ชื่อบริการ>.onrender.com/health ต้องได้ {"ok":true,...}
4. ไม่ต้องเปลี่ยน DEV_PASSWORD
