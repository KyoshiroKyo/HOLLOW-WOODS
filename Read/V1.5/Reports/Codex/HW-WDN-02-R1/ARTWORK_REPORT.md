# WDN-02-R1 · Bàn giao artwork thực tế

Gốc WDN-02 ở `471e648`. ZIP WDN-02 khớp SHA-256 `B3638B9200417D5C8DF830B83CA3B68051D7E70D1105F648C4069F52C7678450`. DEV04 ở `913077b`. Các thành phần art, preview và hồ sơ trước R1 giữ ở thư mục gốc tương ứng.

| Form | Bắc | Nam | Tây | Đông |
|---|---|---|---|---|
| Cưỡi ngựa | R1 mới | R1 mới | R1 đồng bộ và R7 giữ nguyên | R1 mới |
| Bộ chiến | R1 mới | R1 đồng bộ và R7 giữ nguyên | R1 mới | R1 mới |
| Chiến Mã U Linh | R1 mới | R1 mới | R1 đồng bộ và R7 giữ nguyên | R1 mới |

**Artwork mới sản xuất.** Chín ô trước đây thiếu đã có PNG RGBA native và OpenRaster. Ba hướng từng có R7 cũng có ứng viên R1 riêng để duyệt cả bộ đồng nhất. Từng hướng dựng từ đúng hình V3.2 Original, với mặt nạ theo hướng, lấy mẫu có trọng số alpha, xử lý biên theo diện tích, palette riêng theo vật liệu, bỏ nhiễu rời ngoài cụm hiệu ứng, phân vùng lớp và chốt đường đất. Hình giữ cổ giáp trống, Crown xanh bất đối xứng, viền đồng, áo đen với nội vi đỏ rượu và móng Linh Hỏa. Pose không dùng lật hoặc xoay để điền hướng. Đây là artwork pixel dựng lại có nguồn V3.2, không phải bộ 12 hình vẽ lại từ khung trắng.

**Lớp.** 12 composite và 12 hồ sơ OpenRaster chứa lớp theo đúng thứ tự pha trộn. Source bao gồm mặt nạ tọa độ và PNG RGBA lớp. Vật liệu nhìn thấy được tách theo từng pose: thân rider/ngựa, viền giáp, áo choàng, Crown, trang bị, bờm, đuôi, vó và bóng. Những vùng khuất trong ảnh Original không được tái tạo suy đoán. Vì vậy layer thể hiện phần nhìn thấy của idle, chưa thể dùng để chuyển động độc lập toàn bộ. Mounted Bắc/Nam không có bờm ngựa tách riêng ở góc nhìn nguồn. Đuôi khuất ở Nam. Dấu yên tại những góc bị che là neo ứng viên cần hiệu chuẩn khi có rig chuyển động.

**Trang bị.** Dùng hình học native R3 làm cơ sở, đối chiếu V3.2 Original và ghép trên rig R7. Soul Spear có 37 pixel chỉnh tay gồm mũi, chi tiết vai mũi, đá xanh, đồng và ánh cán. Soulfire Black Sword có 41 pixel chỉnh ở chuôi, viền đồng, đá, đường sống và ánh thép. PNG riêng của từng vũ khí là một khối alpha liền, có composite trên đúng form R7. Grip vẫn là (81,65) cho thương và (34,64) cho kiếm. Các hướng khác của pose R1 dùng góc vũ khí riêng lấy từ V3.2 Original. Bộ vũ khí chỉnh tay riêng mới có hai góc kể trên.

**Chân dung.** PNG ứng viên 456×504 được dựng từ ảnh V3.2 Original độ phân giải cao. Bản cắt tập trung vào cổ trống, Crown, vai giáp và một phần kiếm, với nền và sắc độ cho khung Gothic PILOT-R3. Không dùng sprite gameplay phóng lớn. PNG và ảnh mockup hội thoại đều là candidate.

| Tỷ lệ thử | Bằng chứng và giới hạn |
|---|---|
| Native 1× | Kiểm lưới pixel, thứ tự layer và neo trên nguyên canvas 128/160 |
| 0,65×, 0,80×, 1,00× | Chạy cùng camera 2,2× với frame runtime Meliodas, Vaelen và Mordric. Mức 0,65× nhỏ nhất, 0,80× giữ đọc tốt hoa văn, 1,00× nhấn dáng lớn. Chưa chốt scale production |
| Neo và clipping | 12/12 composite khớp layer, phần ảnh hữu hình dừng trước root đúng 1 px và bóng có alpha tại root. Không có pixel chạm viền canvas hoặc lớp opaque đè trùng. Các điểm chân/móng, tay, Crown, bờm/đuôi và yên ứng viên có trong manifest |
| Kiểm tra hiển thị | Chromium kiểm bốn hướng, ba form, scale, bật tắt lớp, neo, bóng, lưới, so R7, so Original, kho vũ khí và portrait. 12 tệp OpenRaster qua kiểm CRC |

**Còn chờ.** Owner duyệt hình 12 pose, hai vũ khí, chân dung và scale. Muốn làm animation cần vẽ hoàn thiện các phần khuất và hiệu chỉnh yên, áo choàng, grip/occlusion từng frame. Quyền tái phân phối artwork chưa được xác minh. R1 không tạo tích hợp CHAR-006, không thay đổi Canon hoặc Save Schema 3. Năm vùng DRAFT giữ khóa. WDN-03 chưa bắt đầu.
