# Ma trận animation · Hướng và phạm vi sản xuất

| Form | North | South | West | East | Hành động đề xuất (đủ bốn hướng) |
|---|---|---|---|---|---|
| Dismounted | Ảnh tham chiếu | Ảnh tham chiếu + R7 idle tĩnh | Ảnh tham chiếu | Ảnh tham chiếu | Idle/Armed 8, Walk 10, Run 12, Turn 6, Roll 10, Guard 8, Sword I/II/III 12/12/14, Special I/II 16, Ultimate 24, Powerup 18, Hurt 6, Kneel/Recognition 12, Mist 16, Defeat chưa chốt |
| Mounted | Ảnh tham chiếu | Ảnh tham chiếu | Ảnh tham chiếu + R7 idle tĩnh | Ảnh tham chiếu | Idle/Rest 8, Walk 10, Trot/Gallop 12, Turn 8, Rear 12, Stop 8, Spear I/II 12/14, Special 16, Ultimate 24, Powerup 16, Hurt 6 |
| Warhorse | Ảnh tham chiếu | Ảnh tham chiếu | Ảnh tham chiếu + R7 idle tĩnh | Ảnh tham chiếu | Idle, Walk, Trot, Gallop, Turn, Rear, Stop, appear/fade; frame count chưa duyệt |

Số frame lấy từ backlog V3.1/V3.2, phục vụ dự toán. Trình tự tối thiểu sau W02: idle chuẩn, đối chiếu hướng/điểm neo, locomotion, telegraph/recovery, handoff, cuối cùng phần kết. Dismount 16, Unhorsed 16, Ground Recovery 12, Soul Spear Dissolve 16, Horse Mist Disappear 20, Soulblade Manifestation 16, Soulfire Awakening 24 là đề xuất nguồn. Mount/Horse Summon chỉ tiếp tục nếu Owner duyệt. Transition và VFX hướng 20–24 FPS, walk 12–16, chạy/gallop 16–20. Thiếu tất cả clip production và chín idle tách lớp ở độ phủ R7.

| Nhóm | Lớp/neo và marker cần chốt |
|---|---|
| Dismounted | Body/cape, shadow, crown, hand, blade, blade VFX, grip; foot/ground; telegraph/contact/recovery |
| Mounted | Rider + horse dùng cùng root/clock; saddle/rider seat, hoof/ground, crown, grip, spear, mane/tail/hoof VFX; commit handoff riêng |
| Warhorse | Body, shadow, mane/tail/hoof, saddle; chuyển root tại điểm đã chốt; không có rider duplicate |
| Soulfire | Dormant 12; movement/recognition 12–16; awakening 20–24; ultimate 24–32; fade 16, số frame đều đề xuất. Kiểm neo/culling và opacity theo trạng thái |
