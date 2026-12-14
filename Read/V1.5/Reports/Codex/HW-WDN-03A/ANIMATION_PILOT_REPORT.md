# WDN-03A · Bàn giao Animation Pilot

Nhận lệnh duyệt hướng hình ảnh 12 pose R1 tại `31f4be0`. Pilot dùng V3.2 Original, vũ khí R1 ở trạng thái ứng viên và tỷ lệ preview mặc định 0,80×. Khung cơ sở R1, R7 và OpenRaster gốc giữ nguyên. WDN-03A có 23 clip hướng Tây, 275 frame raster, tám atlas trên Phaser và tám GIF. Sprite playback 12–18 FPS. Sandbox nhắm 60 FPS và đo xấp xỉ 60 FPS trên Chromium hiện tại.

## Đã sản xuất và kiểm tra ở hướng Tây

| Form | Clip đã kiểm | Phạm vi |
|---|---|---|
| Bộ chiến | Idle, Walk, Run, Sword Attack, Hurt | Chân gần và xa có các mốc trụ, tay cầm bám kiếm, tà áo chạy lệch pha theo quán tính |
| Mounted | Idle, Walk, Gallop, Spear Attack, Stop | Rider lấy tọa độ yên từ clock chiến mã, trường thương dùng ổ tay và marker báo chiêu/chạm/thu |
| Warhorse | Idle, Walk, Gallop, Stop | Chân được dựng theo cặp và chu kỳ, bờm và đuôi dùng chuyển động riêng |
| Chuyển dạng, trang bị và hiệu ứng | Dismount, Spear Dissolve, Sword Manifestation, Soulfire Dormant, Movement, Recognition | Dismount phát marker chuyển quyền root một lần, tiếp đất đúng marker và ghi đúng một rider và một chiến mã |
| Turn | Ba bài xoay trụ ở hướng Tây | Bài thử đổi trụ, đầu hoặc thân hất theo nhịp; chưa có clip đổi sang một hướng khác |

**Còn thiếu.** Các pose Bắc, Nam và Đông hiện chỉ xem tĩnh. Turn đủ hướng chưa sản xuất. Những phần khuất được tái tạo cho rig Tây cần chỉnh riêng khi làm ảnh các hướng còn lại. Chân dung và scale runtime chưa khóa. Pilot chờ Owner duyệt chuyển động. WDN-03B và tích hợp production chưa bắt đầu.

## Artwork, timeline và kiểm tra

- Mask giáp, thân, áo, đầu ngựa, đuôi, bờm và các lớp Linh Hỏa lấy từ PNG R1 tương ứng. Các bề mặt được hé khi chuyển động, khớp tay/chân, gân ngựa, găng và mảng dưới giáp được dựng theo từng đoạn khớp rồi raster hóa bằng palette V3.2. Không tạo chuyển động bằng dịch chuyển cả sprite tĩnh.
- Cùng dữ liệu chiến mã được dùng cho năm clip chung Mounted và Warhorse. Pose lấy từ một clock theo frame; atlas tách layer. Handoff dùng hai quyền root theo thứ tự và chuyển đúng một lần. Continuity vùng hông ở marker sai khác khoảng 1,41 native px tại ranh giới. Hai chân ở trạng thái trụ tại marker tiếp đất. Vũ khí tan theo pixel và kiếm hiện hình quanh ổ tay.
- Chạy kiểm tra 275 frame về biên canvas, pixel trắng rời, vị trí bàn tay, Crown, bóng, yên, tọa độ trụ và các frame thiếu. Tốc độ nền đi cùng động tác để kiểm độ trượt chân. Kiểm bảy gait cho sai lệch mỗi cặp frame trụ ở mức lượng tử của pixel. 23 contact sheet chứa toàn bộ frame. Các ảnh và video vẫn là bằng chứng của sandbox, chưa có dữ liệu encounter trong game.
- Browser kiểm phát, dừng, tua, bước từng frame, chọn hướng và form, ẩn Linh Hỏa/lớp, ba tốc độ và ba tỷ lệ. WebM ghi chính canvas sandbox và được Chromium giải mã lại. Metadata, bằng chứng kiểm tra tầng kỹ thuật và phân loại clip có trong thư mục bàn giao.
- V3.2 Original và nội dung DEV04 tại `913077b` giữ nguyên. Save Schema 3, Canon, năm vùng DRAFT và các nhân vật hiện có giữ nguyên. Gói dùng để review nội bộ, quyền tái phân phối chưa được xác minh.
