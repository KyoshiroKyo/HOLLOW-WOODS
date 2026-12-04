# HW-BOSS-WORLD-REFORGE-02 · Kiểm kê và sửa hình ảnh

Baseline DEV04 là 47b5e36. Bản chạy localhost:3000 dùng nhánh riêng codex/boss-world-reforge-02.

| Boss | Content ID và runtime | Encounter |
| --- | --- | --- |
| Sir Mordric | HW-MON-BOSS-000002, boss_hooded_knight, HoodedKnightBoss | Deep Forest. Giới thiệu và kết trận dùng hooded_knight_encounter_intro và hooded_knight_encounter_defeat. 300 HP. Gắn với SQ08_PURIFY_FALLEN và quest_corrupted_crest. |
| Shadow Behemoth | HW-MON-BOSS-000003, boss_shadow_behemoth, ShadowBehemothBoss | Silent Mire. Sinh hoạt hoang dã theo lượt ghé, điểm xuất hiện DEV04, một mat_shadow_essence khi hạ. Không có boss quest hay encounter ID tách riêng trong code. |
| Mire Warden | HW-MON-BOSS-000001, mon_mire_warden, BossMireWarden | Broken Bell Shrine. BossEncounterSystem quản lý hoàn tất, khiên, phong ấn và relic_heart_of_roots. Nhánh thắng bằng HP hoặc ba nấc phong ấn. |

Phaser hiện dựng ba boss trên. Các lớp The Listener và The Echo có vòng đời riêng trong gameplay. Năm vùng Pending giữ cổng hiện có.

## Asset Identity Registry

| Thực thể | Nguồn và kết quả |
| --- | --- |
| Sir Vaelen | npc_campfire_knight, alias npc_campfire_knight_legacy và trợ chiến vaelen_encounter_ally là cùng nhân vật. Giữ cả hai sheet và portrait gốc. Class NPC chỉ cấp nhận diện Vaelen theo hai ID được khai báo. |
| Fallen Knight và hộ vệ Mordric | Texture fallen_knight_sheet khác key với Vaelen nhưng dùng cùng hình giáp từ 2D SL Knight v1.0, thấy được khi đối chiếu frame. NEED_ARTWORK. Chế độ guardPreview=1 dùng tạm frame Blind Huntress có sẵn trong Pixel_Art. Diện mạo production mặc định chờ Owner duyệt lựa chọn phù hợp. |
| FallenKnightApparition | Dùng sheet Fallen Knight gốc. Phần artwork riêng chờ cùng quyết định. |
| Dread Horseman | Sheet và portrait Dread Horseman riêng. Giữ nguyên. |
| Meliodas | Giữ nhận diện và atlas hiện có. |

## Nguyên nhân và sửa đổi

- Mordric trượt vì trạng thái walk chạy animation idle. Frame 4–7 còn mảnh kiếm trắng rời ở hàng 146–159 dưới chân. Tách clip chạy từ GIF gốc, chuẩn hóa điểm chân vào ô 160 px và loại mảnh trắng của frame idle. Vị trí vật lý và HP giữ nguyên. Nhát chém có cửa sổ va chạm theo phần vung kiếm. Defeat dùng chuỗi quỳ một lượt trước fade.
- Warden lật ảnh bất đối xứng quanh tâm cả ô 247 px trong khi thân lệch tâm. Đổi pivot hiển thị theo hướng, giữ collider, đồng bộ tốc độ frame đi và đuổi. Dấu sáng trên đầu và phần đuôi trắng có trong sprite nguồn của Warden.
- Behemoth có 12 px trong suốt dưới chân và thiếu bóng riêng. Neo sprite và bóng theo nền, bù offset body. Ba clip đập khớp báo trước, tiếp đất và phục hồi. Cú đập giữ mức sát thương cũ và chỉ trúng một lần mỗi đòn.
- Whispering Clearing là vùng nghi lễ. Nền tím nguyên gốc phủ kín cả hình chữ nhật. Chuyển nền qua mask hữu cơ để giữ lõi nghi lễ, lớp điều hướng và nền rừng. Tiled bổ sung đường, nền đá và cảnh quan hiện có quanh ba đấu trường.
- HUD Warden đặt tiến trình phong ấn dưới đồng hồ. HP boss và người chơi lấy cùng giá trị với thanh tỷ lệ. Mẫu chữ tiêu đề nhiệm vụ dùng font văn bản thường. Ảnh Owner nhắc tới chưa có trong tệp đính kèm nên danh tính biểu tượng lỗi cụ thể chưa xác minh.

Video Before và After lấy từ những lượt chơi trên localhost. Fixture dùng để đặt cờ, trang bị và vào khu vực. Các lượt sau dùng nút điều khiển thực tế để giao chiến. Lượt Warden đặt vị trí người chơi ở gần trụ để kiểm tra từng trụ.
