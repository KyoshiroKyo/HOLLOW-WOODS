# Tuyến điều tra và đấu trường thử nghiệm

| Vùng | Đánh giá | Quyết định nghiên cứu |
|---|---|---|
| Rừng Sâu `deep_forest` | Khu active 1728×640, cận đường Mordric và Khoảng Trống Thì Thầm. Cần tách khỏi arena Mordric, khỏi puzzle và collision cửa hiện hữu | Ưu tiên đề xuất một lối phụ cùng tầng; không đặt tọa độ integration trước khảo sát thực địa W06 |
| Đường Mòn Quanh Co `crooked_path` | Active; registry nối Rừng Sâu đi hai chiều | Đặt dấu móng bên lề, không chặn cổng Đông hay đường chính |
| Khoảng Trống Thì Thầm `sub_whispering_clearing` | Active, nằm trong phạm vi parent; có nội dung hiện hữu | Chỉ nghiên cứu điểm quan sát ngoài vùng chiến đấu, không đổi encounter |
| Hầm Mộ Cổ Ngữ `sunken_crypt_ruins` | DRAFT; phù hợp bia mộ, đường trong hẹp đối với cú lấy đà | Giữ dự trữ, không khai thác bia hiện tại làm bằng chứng danh tính |
| Thánh Địa Cây Đại Ngàn `whispering_grove_sanctum` | DRAFT; phù hợp gợi lời thề, đánh boss có nguy cơ xung đột Sanctuary | Giữ dự trữ |
| Hang Cội Rễ Hư Vô `veil_origin_cavern` | DRAFT; có ràng buộc về gate và main Ending | Giữ dự trữ, loại khỏi route WDN-01 |

Tuyến đề xuất: Mordric → Rừng Sâu/Đường Mòn Quanh Co → Rừng Sâu → Khoảng Trống Thì Thầm → lối phụ chưa triển khai → sân thử → trở về Mordric. Registry hiện có phục vụ đoạn Rừng Sâu ↔ Đường Mòn Quanh Co. Dùng đường nội khu đã có để tới Clearing; xác minh điểm đặt ở W06. Cả năm khu DRAFT giữ nguyên khóa. Vòng điều tra có thể dừng và tiếp tục, không thay main route.

## Tiled thử nghiệm

Mở `last_vigil_arena.tmj`; nền cỏ, lối đá, sân trong, khối kiến trúc và các mốc đến từ tileset sẵn có. Một map hữu hạn, không đặt world origin, scene loader hay zone ID. Các object path và marker có chú giải trong Tiled, không sinh boss. Layer collision chỉ ghi hình có vật chắn hiển thị trên map. Lối vào và lối ra chung trục, không có tường vô hình. Arena thử rộng 1280×896; vòng Mounted có hai trục chạy và ngách né, bộ chiến diễn ở sàn trung tâm, chiến mã có điểm lùi. Chạy kiểm lưới đi bộ để xác minh connected route. Chỉ khi W06 được phê duyệt mới chọn vị trí thật và đo camera, hitbox, đường charge, nhịp né, luồng rút lui và ảnh hưởng tới encounter lân cận.
