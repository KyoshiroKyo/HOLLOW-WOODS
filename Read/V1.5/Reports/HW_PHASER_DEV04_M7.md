# HW-PHASER-DEV04 · Tích hợp bản đồ và Continue

Bốn bản đồ đang được dùng trong Phaser. Các checkpoint M0–M5 giữ nguyên Zone ID, mốc nhiệm vụ, NPC, Sanity, sự kiện và cơ chế mở khóa. Chạy bằng bàn phím và chuột từ Fog Crossing qua Bellhollow, vào Outer Woods rồi quay lại. Một lượt riêng mở Cổng Đông qua Garth, đi vào Crooked Path và mở World Map. Các lượt ghi nhận 0 HTTP 404 và 0 lỗi console.

Khi Continue, game đọc Save Schema 3 và dùng điều kiện mở vùng hiện hữu trước khi tìm điểm đứng. Vị trí thuộc vùng chồng ranh giới được đối chiếu theo vùng thực tế và collider của vùng đó được dựng trước khi kiểm tra. Bốn tình huống bên dưới dùng bản lưu thử nghiệm DEV03-R2 trong các browser context tách biệt.

| Save thử | Kết quả |
| --- | --- |
| Bellhollow tại 822, 320 | Tiếp tục đúng tọa độ |
| Bellhollow tại footprint giếng | Điều chỉnh sang 741, 366 |
| Tọa độ ngoài thế giới | Hồi về điểm an toàn 750, 260 |
| Crooked Path còn khóa | Hồi về đầu đường Bellhollow 1540, 280. Cổng Đông vẫn khóa |

Cả bốn trường hợp giữ Schema 3 và nằm ngoài collider tĩnh. TypeScript, verify:data 15/15, build và P2Game validator 23/23 đạt. Báo cáo P2Game có cảnh báo về 6 media cũ không tham chiếu.
