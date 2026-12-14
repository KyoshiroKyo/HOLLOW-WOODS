# Hợp đồng layer và điểm neo WDN-02

Mỗi clip tương lai trỏ đến form/hướng, canvas chưa trim và root. Mỗi layer có slot ngữ nghĩa, nguồn PNG RGBA, thứ tự, điểm cục bộ và provenance. Transform chỉ dùng anchor và scale chung. Shadow vẽ dưới root. Giữ texture dùng chung nếu hash, canvas và tọa độ tương thích; một actor mounted chỉ dựng một horse body. Khi dismount, thay quyền root trước khi bật chiến mã độc lập. WDN-02 không thêm logic handoff production.

| Slot | Phạm vi đã có | Công việc art còn thiếu |
|---|---|---|
| Rider body, armor và cloak | Body R7 gộp giáp và hai mặt áo ở Mounted Tây và Dismounted Nam | Layer armor và cloak độc lập, đặc biệt phần che lưng, vai, tà và yên |
| Crown | Hai rider pose R7 | Native asymmetric Crown theo hướng còn lại. Quyết định các cụm tàn lửa nhỏ khi duyệt |
| Soul Spear và Soulblade | R7/R5 + ứng viên R3 trong đúng rig | Handedness/occlusion ở hướng còn thiếu, tinh chỉnh mỹ thuật dựa trên các asset đã duyệt |
| Horse body, horse armor, saddle | Horse body R7 gộp armor và yên, shared Tây | Layer giáp ngựa, yên và phần ngựa nằm dưới rider ở đủ bốn hướng |
| Mane, Tail, Hooves | Ba layer riêng R7 hướng Tây | Thiết kế cùng ngựa trên ba hướng còn thiếu, móng giữ contact khi chuyển frame |
| Shadow và optional VFX | Bóng R7 và VFX vũ khí tách; có grip occlusion riêng cho bộ chiến Nam | Chốt shape bóng theo từng form, khai báo layer che tay/giáo ở mọi góc |

Trong PNG gốc, West Horse Body cùng Mane, Tail và Hooves giống byte giữa Mounted và Warhorse. Preview nạp texture RGBA chung nhưng dựng một body riêng cho mỗi ô so sánh. VFX và thể tích nhìn thấy được kiểm bằng layer order, không suy ra các phần khuất từ ảnh phẳng. `ANCHOR_MANIFEST.json` đánh dấu các slot còn gộp và mô tả trực tiếp phần cần HW–Design bổ sung.

R7 và Original là tài liệu nội bộ. Provenance ghi nguồn và SHA-256 từng ảnh; quyền tái phân phối chưa được xác minh. Hình dùng trong gói thuộc các nguồn trước đây của dự án, gồm một số upstream có nguồn gốc sinh ảnh được khai báo trong hồ sơ R5/R6. WDN-02 không tạo hình bằng AI. Phaser có giấy phép MIT đính kèm. Registry DEV04 có ghi quyền thương mại cho Fellor và 2D_SL_Knight, còn Hooded Knight ghi chưa xác minh giấy phép trong ZIP nguồn; gói này vẫn giới hạn ở review nội bộ. Không dùng ảnh ba nhân vật DEV04 làm sprite hay portrait thay CHAR-006.
