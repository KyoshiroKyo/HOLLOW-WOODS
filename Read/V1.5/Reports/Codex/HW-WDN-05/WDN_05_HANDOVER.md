# The Last Vigil · Phiên Gác Cuối Cùng

**HOLLOW WOODS · WDN-05 · Chương I–V · Windows development build**

Giải nén toàn bộ ZIP rồi mở `WINDOWS/PLAY_THE_LAST_VIGIL.bat`. Launcher mở game chính trong trình duyệt trên Windows. Tiếp tục save Schema 3 của DEV04 sau khi đã hoàn tất cảnh từ biệt của Mordric và trả huy hiệu cho Vaelen. Trở lại gặp Sir Mordric tại Rừng Sâu. Nếu đây là lần đầu nghe phần dẫn ký ức, hãy đọc hết rồi nói chuyện với ông lần nữa. Dùng E để quan sát và J để xem lộ trình trong Journal.

| Chương | Nội dung trong bản này |
|---|---|
| I · Người Vẫn Đứng Gác | Hỏi Mordric về kỵ sĩ, chiến mã hoặc lời thề. Có thể tạm hoãn rồi quay lại. Tư thế tuyên thệ dùng hình R20. |
| II · Dấu Vết Linh Hỏa | Hai dấu ở lề Bắc Đường Mòn Quanh Co đọc theo bất kỳ thứ tự nào. |
| III · Lời Thề Không Tên | Sổ Xưởng Chuông, ba mảnh bia Rừng Sâu và hội thoại Vaelen ở Trạm Lửa. Dấu đục cho phép suy ra thứ tự ghép. |
| IV · Tiếng Vó Trong Sương | Nghe vọng ở mép Khoảng Trống Thì Thầm. Mounted Warden đi qua bằng animation WDN-04, dừng nhìn và khuất. Có thể xem lại nếu rời đi trước mốc chứng kiến. |
| V · Người Gác Đường Cổ | Ba mốc dẫn tới sân gác phía bắc Rừng Sâu. Đối thoại kết thúc tại trạng thái sẵn sàng. Lối đi bộ trở về vẫn mở. |

Chương VI **Ngọn Thương Linh Hồn**, VII **Hắc Kiếm Linh Hỏa** và VIII **Phiên Gác Cuối Cùng** giữ ở phạm vi thiết kế WDN-01. Bản này giữ điều kiện nhận diện và Ending của DEV04. CHAR-006 nằm ngoài danh sách boss hiện hành. Tỷ lệ phát triển 0,80×.

## Nguồn và bằng chứng

- `SOURCE` chứa mã đã thêm/sửa, dữ liệu quest và thoại cùng patch văn bản. Áp dụng trên worktree ở `680c4f5`. Runtime atlas dùng bộ tài nguyên `WINDOWS/game/assets/char006`; bản Windows trong ZIP đã ghép đủ.
- Tiled chỉnh được tại `WINDOWS/game/assets/char006/arena/last-vigil-arena.tmj` cùng hai tileset cạnh nó. Chạy `node scripts/warden/render-last-vigil-arena.cjs` từ source tích hợp để render PNG sau khi sửa ô gạch.
- `evidence` có tám video, bằng chứng Save/Continue, kết quả kiểm tra dữ liệu và bảng đo runtime. Video toàn tuyến dùng hồ sơ kiểm thử dựa trên save DEV04 và một số điểm đặt vị trí QA. Các thao tác E, WASD, lựa chọn thoại, lưu thủ công và Continue được gửi vào game thật.
- `STATE.json` ghi checkpoint. `SHA256SUMS.txt` dùng để kiểm tra gói. Artwork V3.2 Original có nguồn từ các bản bàn giao đã pin; quyền phân phối chưa được xác minh.
