# WDN-03B · Animation Build

Gốc kỹ thuật WDN-03A ở `304a8bb`. 23 clip, 275 frame và gói Pilot giữ nguyên. WDN-03B là revision tách biệt với dữ liệu chạy game.

| Kiểm tra | Kết quả |
|---|---|
| Clip có ảnh chuyển động | 176 clip, 2.568 frame. Bộ chiến, Mounted và Warhorse dùng đủ Bắc, Nam, Tây, Đông |
| Phân loại | 152 clip qua các kiểm tra áp dụng, 24 prototype Turn, 0 clip ngoài Turn có lưu ý kỹ thuật |
| Dựng lại atlas | 2.568 frame. 0 frame sai, 0 pixel sai, 0 pixel alpha sai. 0 frame chạm biên |
| Dùng chung chiến mã | 24 chu kỳ theo hướng dùng chung texture ngựa, pha và điểm vó |
| Timeline | 176 clip có kết quả marker tương đương ở 30/60 FPS mô phỏng. Kiểm hủy ở hai phía handoff trong Phaser ở bốn hướng. Phím Esc vật lý qua 8 lượt. |
| Sandbox | WASD kiểm tra bốn hướng cho cả ba form. Vật cản kiểm trên hồ sơ Tiled. Tỷ lệ mặc định 0,80× |
| Số đo Chromium | 30 mục tiêu → 30,79 FPS quan sát, 5 atlas đang lưu · 60 mục tiêu → 59,96 FPS quan sát, 5 atlas đang lưu |

## Nội dung đã thực hiện

- So Tây Before/After gồm Run, Gallop, Sword Attack, Spear Attack và Dismount. Dismount có marker chuẩn bị, chuyển chân, rời yên, tiếp đất và hiện Soulblade.
- Bắc, Nam và Đông tách lớp từ PNG R1 từng hướng. Các khớp và bề mặt khuất dùng tạo hình pixel theo form. Việc dựng hướng giữ nguyên pose gốc và không xoay hoặc mirror cả sprite. Các clip Turn đổi thật sang hướng đích với chuyển quyền có marker. Art góc chéo còn thiếu nên Turn xếp prototype.
- Guard, Dodge, chuỗi đòn, Hurt/Stagger, Defeat/Kneel, Trot/Rear, sương và Linh Hỏa nằm trong sandbox. Backlog kỹ năng ngoài phạm vi chưa có clip và chưa đặt cơ chế.
- Tiled có tệp .tmj chỉnh được và collider theo đá hiển thị. Chỉ số RAM atlas trong SANDBOX_QA là dung lượng RGBA ước lượng và JS heap Chromium. VRAM GPU chưa được đo.

## Tồn đọng

- Chờ Owner duyệt chuyển động cuối, keyframe Turn chéo, các clip special trong backlog và scale production. Quyền tái phân phối artwork chưa được xác minh.
- DEV04 ở `913077b`, Save Schema 3, Canon, các boss và khóa năm vùng DRAFT được bảo toàn. WDN-04 chưa mở.
