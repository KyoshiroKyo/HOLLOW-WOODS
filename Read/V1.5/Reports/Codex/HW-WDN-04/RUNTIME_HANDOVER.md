# WDN-04 · The Headless Warden

**V3.2 Original · CHAR-006 · Bản tích hợp kỹ thuật Windows**

Mở `WINDOWS/OPEN_WARDEN_PREVIEW.cmd` để vào sân thử. `WINDOWS/PLAY_HOLLOW_WOODS.bat` mở DEV04 ở điểm vào và cổng lưu cũ. Mã nguồn bổ sung nằm trong `source/`. `WINDOWS/developer/wdn-assets/RUNTIME_ASSETS.json` ghi nguồn và SHA-256 của tài nguyên.

| Hạng mục | Đã xác minh |
|---|---|
| Asset | 176 clip, 2.592 frame, 85 atlas theo WDN-03B-R1 `7e4ce26`. 179 file runtime gồm projection metadata gọn; atlas PNG/JSON, metadata và manifest neo gốc có SHA khớp. Tỷ lệ phát triển 0,80×. |
| Thực thể | Một timeline dùng chung rider và ngựa trong từng pose. Hướng chính có Walk, Run, Trot, Gallop, Turn, Stop, Guard, Dodge, Hurt và Stagger theo form. Tâm vật lý dựa trên chân/vó, footprint riêng cho từng form và tách khỏi bounds ảnh. |
| Kiểm tra Tiled | Dùng bản đồ Tiled của WDN-03B-R1, cùng bộ ô gốc. Chướng ngại vẽ theo đáy collider và actor theo Y. Lượt chơi dùng phím đi vào trụ đá phía đông bị chặn tại x≈945, rồi vòng qua tới x>1040. Camera 2,2× và artwork Meliodas thật làm đối chiếu tỷ lệ. |
| Combat fixture | Hai đòn thương và ba đòn kiếm đều có telegraph, một contact, recovery, completion. Bia tập chỉ ghi nhận hit tại contact theo corridor của đòn. Guard, Dodge, Hurt, Stagger, Defeat, Recognition và Awakening có điểm thử riêng. |
| Xuống ngựa | Dùng X ở đủ Bắc, Đông, Nam, Tây. Mỗi lượt có một handoff, landing, hiện kiếm và completion. Esc trước handoff giữ cưỡi ngựa. Esc sau handoff hoàn tất đáp đất; chiến mã có điều khiển riêng bằng B sau khi tách. Đã thử pause/resume giữa handoff. |
| Soulfire | Cao, trung bình và thấp đều giữ Crown, Mane, Tail và Hooves. MEDIUM giảm alpha lớp hiệu ứng trang trí vũ khí, LOW tắt riêng lớp đó. |
| Vòng đời | Tải theo clip, chia sẻ lượt tải atlas trùng, giữ lease cho renderer đang dùng và hủy request/texture khi rời sân. Kiểm năm vòng rời/vào với 0 atlas CHAR-006 và 0 actor sau mỗi lần shutdown. |
| Build và hồi quy | Typecheck, verify:data 15/15, build Vite, Save Schema 3, Quest/Ending 23/23, quét asset và 176 timeline ở 30/60 FPS mô phỏng. Kiểm thử portal Fog Crossing → Bellhollow bằng phím thật và Continue với save thử Schema 3. |
| Boss DEV04 | Runtime fixture kiểm Mire Warden nạp đủ sáu animation, mở được đài phía đông tại x≈4694. Các boss khác kế thừa bản Windows DEV04 đã đối chiếu byte; phạm vi này chưa chơi lại các trận đó. |
| Bản Windows | 338 file game DEV04 khớp byte. Launcher Preview PowerShell chạy loopback và không tạo khóa lưu. Sáu video đọc được trong Chromium. Smoke preview không có lỗi JavaScript hoặc phản hồi 4xx. |

DEV04 tại `913077b` giữ nguyên luồng chơi. SQ08, Save Schema 3, Ending Gate và khóa năm vùng DRAFT được bảo toàn. CHAR-006 chỉ được khởi tạo ở điểm vào Developer Preview. Không có nhịp chuyển phase theo HP, AI boss, ngưỡng sức mạnh, cooldown, phần thưởng, quest, spawn hoặc triệu hồi lại chiến mã được chốt ở revision này.

## Còn lại

- Các kỹ năng trong backlog Bible gồm Phantom Riders, Emerald Veil, The Eternal Vigil, Forgotten Oath, Phantom Legion và The Last Vigil chưa có bộ clip runtime được duyệt. Mount ngược và triệu hồi lại chiến mã cũng chưa có đặc tả được duyệt.
- Đường nét giáp thay đổi nhẹ khi qua một số góc Turn. Đây là Visual Backlog đã tiếp nhận từ WDN-03B-R1.
- Tỷ lệ 0,80× là mặc định phát triển. Chất lượng chuyển cảnh còn phụ thuộc GPU, dung lượng texture đo theo RGBA giải nén ước tính. Quyền phân phối artwork chưa được xác minh.
