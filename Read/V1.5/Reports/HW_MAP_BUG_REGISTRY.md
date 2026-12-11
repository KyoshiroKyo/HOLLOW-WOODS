# HW-MAP-BUG-REGISTRY — DANH MỤC LỖI BẢN ĐỒ, ĐIỀU HƯỚNG & MÔI TRƯỜNG (HW-MAP-00)

- **Nguồn dữ liệu:** `HW-MAP-00` (Static Scan + `dist/` Playwright WASD `Noclip OFF` + Vite Dev `/?dev=1` `F9` Overlay)
- **Nguyên tắc:** Giữ nguyên và tham chiếu chéo các Bug ID đã tồn tại (`BUG-033`, `H4-NEW-01`, `H4-NEW-05`, `HW-H4-03-AUDIT`), không tạo bản sao trùng lặp.

---

## 1. Tham Chiếu Bug Cũ Liên Quan (Tồn Đọng Từ Phase 1 / 2)

| Existing ID | Mức độ | Trạng thái hiện tại (Xác nhận tại `HW-MAP-00`) | File / Bằng chứng chính |
| :--- | :---: | :--- | :--- |
| **`HW-H4-03-AUDIT`** | **P0** | **CONFIRMED OPEN.** `deep_forest -> abyssal_chasm`: `physics.world.bounds.y = -640` + halfHeight `18` khóa chân người chơi tại `y = -622`, không chạm nổi `triggerRect` (`y: -640..-624`), kể cả khi mở đủ cờ `abyssal_gate_unlocked`. | `GameScene.ts:4066`, `zones.json`, [deep_forest_to_abyssal_chasm_issue_D.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/deep_forest_to_abyssal_chasm_issue_D.png) |
| **`H4-NEW-05`** | **P2** | **CONFIRMED OPEN.** Nhấn `[M]` trong gameplay thực tế kích hoạt Mute âm thanh (`audioMuted: true`), không mở `ParchmentWorldMapModal`; subtitle `L253` hứa `[M] hoặc [ESC]` nhưng bị `L365` ghi đè; nhấn `[M]` trong `JournalModal` lại mở đè World Map lên Journal. | `BlackKnightPlayer.ts`, `UIScene.ts`, [journal_map_E.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/journal_map_E.png) |
| **`BUG-033`** | **P2** | **FIXED-PENDING-OWNER** (layout hộp `ParchmentWorldMapModal` ổn ở `1280x720`, nhưng vẫn fix cứng tọa độ, thiếu zoom/pan/tooltip/`clue` và thiếu 7 vùng -> tách vấn đề mới vào `MAP-BUG-005`). | `ParchmentWorldMapModal.ts:1-628` |
| **`H4-NEW-01`** | **P2** | **PARTIAL / OPEN ON WILDLIFE HABITATS.** Quét tĩnh `WildlifeSystem.ts` (`SKULL_WOLF_HABITATS`, `SHADOW_CROW_HABITATS`, `SHADOW_EYES_HABITATS`, `SHADOW_BEHEMOTH_HABITATS`, `DREAD_HORSEMAN_HABITATS`, `ZONE_HABITATS`) cho thấy vẫn còn tọa độ local 0-based so với world-space bounds. | `WildlifeSystem.ts:45-260` |

---

## 2. Danh Sách Lỗi Bản Đồ Mới Phát Hiện (`MAP-BUG-001` .. `MAP-BUG-012`)

| Bug ID | Mức độ | Phân khu / Hệ thống | Mô tả ngắn & Hậu quả thực tế | Bằng chứng định lượng / Ảnh | Đợt sửa đề xuất |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **`MAP-BUG-001`** | **P0** | `sub_whispering_clearing` | Tường chu vi tự động `auto_south_whispering_grove_sanctum_seg_end` (`x:1640..2080, y:-376..-344`) cắt ngang ngay mặt trên 2 cổng Bắc. Đi `[W]` bị chặn chết ở `y = -326`, không thể tới `to_deep_forest_from_wc` (`y:-350..-320`) lẫn `to_whispering_grove_sanctum` (`y:-360..-336`). Đồng thời 2 trigger Bắc chồng lên nhau `80x14px`, còn lối Nam `-> crooked_path` là đường 1 chiều không có cổng về. | `hw_map_00_runtime_audit.json` L429-460, L1658-1692; [sub_whispering_clearing_f9_F.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/sub_whispering_clearing_f9_F.png) | `HW-MAP-01` |
| **`MAP-BUG-002`** | **P0** | `whispering_grove_sanctum` & `deep_forest` | `whispering_grove_sanctum` (`1120..-800`, `2080..-360`) chồng `480x280` lên `deep_forest` và `480x160` lên `abyssal_chasm`. Hậu quả: spawn `(1600, -420)` và trigger về `to_whispering_clearing_from_wgs` (`x:1560..1640, y:-400..-370`) nằm thẳng trên tường `df_bound_left` (`1600..1630`) + `Rặng Cây Viền Tây Deep Forest` (`1620..1655`). Đi `[S]` từ spawn hay lệch East (`x=1645`) đều kẹt không về được `sub_whispering_clearing`. Ngoài ra tường ranh của thánh địa còn rơi vào lòng `deep_forest`. | `hw_map_00_runtime_audit.json` L461-538; `hw_map_00_gated_reprobe.json`; [deep_forest_abyss_gate_f9_F.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/deep_forest_abyss_gate_f9_F.png) | `HW-MAP-01` |
| **`MAP-BUG-003`** | **P1** | `ancient_rune_puzzle` | (a) Trigger `to_silent_mire_from_puzzle` (`x:3310..3335`) nằm hoàn toàn ngoài `bounds.minX = 3350`; (b) `Đèn Đá Nghi Thức` (`3362..3374, 247..257`) đè collider lên `defaultSpawn` `(3380, 260)` và `to_rune_puzzle`; (c) Khi `sunken_crypt_ruins` chưa mở khóa, đi thẳng Bắc qua `y=150` không có rào chắn mà âm thầm chuyển `currentZoneId` thành `silent_mire` tại `(3520, 148)`. | `hw_map_00_runtime_audit.json` L261-275, L395-410, L1766-1800; [ancient_rune_puzzle_f9_F.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/ancient_rune_puzzle_f9_F.png) | `HW-MAP-01` |
| **`MAP-BUG-004`** | **P1** | `WorldBuilder` (Cây phong đỏ) | Trên overlay `F9`, các cây tán đỏ rải tại `fog_crossing`, `crooked_path`, `broken_bell_shrine` có hộp va chạm tĩnh nằm **giữa tán lá phía trên** thay vì ở gốc thân cây, vừa gây vướng vô hình trên ngọn vừa mất va chạm tại gốc cây. | [fog_crossing_f9_F.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/fog_crossing_f9_F.png), [crooked_path_f9_F.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/crooked_path_f9_F.png), [broken_bell_shrine_f9_F.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/broken_bell_shrine_f9_F.png) | `HW-MAP-01` |
| **`MAP-BUG-005`** | **P1** | `ParchmentWorldMapModal` & `JournalModal` | Thiếu **7/17 phân khu** trên Bản đồ Thế giới (`sub_bell_workshop`, `sub_root_cellar`, `sub_whispering_clearing`, `drowned_mire_depths`, `whispering_grove_sanctum`, `sunken_crypt_ruins`, `veil_origin_cavern`); khi người chơi đứng ở các vùng này, nhãn `"📍 BẠN ĐANG Ở ĐÂY"` biến mất hoàn toàn. `JournalModal` thiếu 5 vùng mở rộng và còn giữ node `the_depths` cũ. | [world_map_E_unmapped_drowned_mire.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/world_map_E_unmapped_drowned_mire.png), `hw_map_00_runtime_audit.json` L58-89 | `HW-MAP-02` |
| **`MAP-BUG-006`** | **P1** | `ZoneConnectionRegistry` | Chỉ đăng ký `10` trong `17` phân khu. Vì `abyssal_chasm` vắng mặt trong Registry, node này xuất hiện trên `ParchmentWorldMapModal` nhưng không có bất kỳ đường nối liên thông nào tới `deep_forest`. | `ZoneConnectionRegistry.ts`, [world_map_E_fog_crossing.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/world_map_E_fog_crossing.png) | `HW-MAP-02` |
| **`MAP-BUG-007`** | **P2** | `ParchmentWorldMapModal` Layout | Tọa độ nút trên bản đồ ngược thực tế địa lý: `abyssal_chasm` đặt tận cực Tây (thực tế chính Bắc `deep_forest`), `outer_woods` đặt Tây-Bắc (thực tế Đông-Nam `bellhollow`), `ancient_rune_puzzle` tách rời Đông-Bắc (thực tế nằm trong `silent_mire`), tạo nhiều dây nối cắt chéo gây rối. | [world_map_E_fog_crossing.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/world_map_E_fog_crossing.png), `ParchmentWorldMapModal.ts` | `HW-MAP-02` |
| **`MAP-BUG-008`** | **P2** | `PlayerState` (`visitedZones`) | Khởi tạo mặc định & `reset()` đều gán `visitedZones = new Set(['fog_crossing', 'bellhollow'])`, khiến người chơi vừa bấm New Game ở `fog_crossing` mở bản đồ đã thấy Làng Bellhollow sáng mở sẵn (`2/10 Khu Vực`). | `PlayerState.ts:52,196`, `hw_map_00_runtime_audit.json` L7-11 | `HW-MAP-02` |
| **`MAP-BUG-009`** | **P2** | Portal / Wall Overlaps nhỏ (`bellhollow`, `crooked_path`, `silent_mire`, `deep_forest`) | (a) `auto_east_fog_crossing_seg_end` che nửa dưới `to_fog_crossing`; (b) `bell_bound_east_bottom` che `32/40px` `to_outer_woods_from_cp`; (c) `shrine_bound_left_bottom` & `auto_east_silent_mire_seg_0` chạm mép hai cổng giữa `silent_mire <-> broken_bell_shrine`; (d) `to_drowned_mire_depths` & `to_veil_origin_cavern` lố biên Nam `4px`; (e) `createMireWater` dùng hộp chữ nhật đỏ lớn chồng lên vũng bùn bầu dục; `Biển Chỉ Dẫn` nằm giữa trigger `to_deep_forest`; `Cột Mốc` chạm mép `to_whispering_clearing`. | `hw_map_00_runtime_audit.json` L199-393; [silent_mire_f9_F.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/silent_mire_f9_F.png) | `HW-MAP-01` |
| **`MAP-BUG-010`** | **P1** | 5 Khu vực mở rộng (`abyssal_chasm`, `drowned_mire_depths`, `whispering_grove_sanctum`, `sunken_crypt_ruins`, `veil_origin_cavern`) | Thiếu hoàn toàn hàm `render*Terrain()` riêng và `renderDecorations()` trong `WorldBuilder.ts`: toàn vùng chỉ là thảm `tileSprite` trơn (`TILE_STONE_FLOOR`, `TILE_SWAMP_MUD`, `TILE_FOREST_GRASS`), không cây cối, không ánh sáng/sương mù, không vật cản môi trường. | `WorldBuilder.ts:345-350`; [abyssal_chasm_overview_A.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/abyssal_chasm_overview_A.png), [drowned_mire_depths_overview_A.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/drowned_mire_depths_overview_A.png), [sunken_crypt_ruins_overview_A.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/sunken_crypt_ruins_overview_A.png), [veil_origin_cavern_overview_A.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/veil_origin_cavern_overview_A.png) | `HW-MAP-03` |
| **`MAP-BUG-011`** | **P2** | Biên ghép vùng & Lệch nền (`whispering_grove_sanctum`, `sub_whispering_clearing`, `sub_bell_workshop`, `outer_woods`) | Mảng cỏ `TILE_FOREST_GRASS` sáng của `whispering_grove_sanctum` đè cắt ngang tạo vết khâu vuông sắc lẹm giữa `deep_forest` & `sub_whispering_clearing`; vòng đá `sub_bell_workshop` đặt trên cỏ rừng; `outer_woods` cắt đường đá vuông góc cứng vào đường đất. | [deep_forest_to_abyssal_chasm_issue_D.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/deep_forest_to_abyssal_chasm_issue_D.png), [sub_whispering_clearing_north_issue_D.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/sub_whispering_clearing_north_issue_D.png), [sub_bell_workshop_overview_A.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/sub_bell_workshop_overview_A.png) | `HW-MAP-04` |
| **`MAP-BUG-012`** | **P2** | `sub_root_cellar` & Ao `sanctuary_farm` | `sub_root_cellar` dựng toàn bộ mặt sàn bằng các hình tròn xanh lơ phẳng (`Graphics` vector placeholder) và chữ nhật đánh dấu `X` thay vì gạch đá/rễ cây Pixel Art; ao nước `sanctuary_farm` là hình tròn vector phẳng viền răng cưa đều và không có collider. | [sub_root_cellar_overview_A.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/sub_root_cellar_overview_A.png), [sanctuary_farm_overview_A.png](file:///G:/HOLLOW%20WOODS/Read/V1.5/Reports/Visuals/HW-MAP-00/sanctuary_farm_overview_A.png) | `HW-MAP-03` / `HW-MAP-04` |

## HW-PHASER-DEV04 World Reforge Expansion

| ID | Kết quả | Kiểm chứng |
| --- | --- | --- |
| H4-NEW-01 | Sửa tọa độ sinh cảnh từ gốc cục bộ sang hệ tọa độ thế giới. Điểm Behemoth được dò trong Silent Mire, ngoài phân khu Cổ Ngữ, tại khoảng (3708, 380). | Video trước và sau. Hạ boss ở vị trí sinh cảnh đã sửa, từ 160 về 0 HP, nhận 1 Tinh Chất Bóng Tối. |
| MAP-BUG-011 | Ghép nền Whispering Clearing vào Deep Forest và Ancient Rune Puzzle vào Silent Mire. Lớp đường Tiled nối hai đầu biên Crooked Path, Silent Mire và Shrine. | Đi bộ qua vùng con và các đường nối. Các vùng khóa vẫn ở trạng thái bản nháp trong editor. |
| MAP-BUG-009 | Kiểm tra lại biên Silent Mire và Broken Bell Shrine. Qua được hai chiều khi đấu trường đã hoàn tất. Rào chắn đóng khi đang đấu Warden theo thiết kế. | Video kiểm tra chuyển vùng, gồm lượt với cờ hoàn tất dựng sẵn. |
| DEV04-ECO-01 | Hiệp sĩ thường canh vị trí ban ngày và phản ứng khi người chơi đến sát hoặc tấn công. Sinh vật về đêm rút khi sang DAY. Hộ vệ Mordric giữ hành vi bảo vệ. | Video cùng vị trí ở Crooked Path và Outer Woods. Kiểm tra vùng bảo hộ của Sir Vaelen vào đêm. |
| MAP-BUG-010 | Năm vùng Pending có tệp Tiled và ảnh xem trước, vẫn giữ khóa truy cập. | Đọc dữ liệu và render Tiled. Gameplay trong năm vùng này chưa được kiểm thử. |

Bằng chứng và giới hạn kiểm thử được tổng hợp trong HW_PHASER_DEV04_EXPANSION.md.

## HW-BOSS-WORLD-REFORGE-02

| ID | Kết quả | Chứng cứ |
| --- | --- | --- |
| MAP-BUG-011 | Whispering Clearing dùng mask alpha hữu cơ, chuyển dần nền tím về nền Deep Forest. Lớp nghi lễ, ba cột và cổng tiến trình giữ nguyên. | Ảnh render Tiled, video đi qua vùng con và viewport gameplay. |
| BOSS-VIS-01 | Mordric idle frame 7 có 48 pixel trắng rời dưới chân. Runtime tiếp tục chạy frame 7 đã sửa. Chân từ hàng 142 về 158, khớp điểm bóng. | Đối chiếu PNG từng frame, sheet, telemetry 0 pixel trắng rời và video tại localhost:3000. |
| BOSS-VIS-02 | Warden lật quanh thân. Behemoth có bóng neo chân và các clip báo đòn, đập và thu đòn riêng. Đã loại các chấm sáng rời ở hàng 67 khi Behemoth còn sống. | Video gameplay ba boss và contact sheet. |
| BOSS-HUD-01 | HP người chơi và HP boss dùng giá trị số chung với thanh. Warden tách HP khỏi phong ấn, đồng hồ và thông báo. | Ảnh HUD khi vỡ khiên và video giao chiến. Ảnh Owner chưa có trong attachment để chốt biểu tượng cụ thể. |
| BOSS-ART-01 | Sir Vaelen được chọn bằng ID. Fallen Knight dùng chung hình giáp Vaelen qua hai sheet khác nhau. | Preview tạm dùng frame Blind Huntress. Tình trạng artwork thay thế production là NEED_ARTWORK. |

BOSS-VIS-01 đã quét toàn bộ 60 frame runtime của Mordric. Trong lượt tiếp tục, frame tấn công 35–38 được sửa để giữ mũi kiếm và bỏ phần thừa tại 36–38. Clip powerup giữ tín hiệu hình ảnh từ asset nguồn.

## HW-PHASER-DEV04-FINAL

- MAP-BUG-005 và MAP-BUG-008 có bằng chứng sửa Journal trong hai lượt New Game. Journal bỏ node the_depths và đồng bộ trạng thái khám phá với Bản đồ Thế giới. Năm vùng khóa vẫn ở trạng thái DRAFT.
- MAP-BUG-010 có bố cục chỉnh sửa được cho năm vùng trong Tiled. Giữ mục runtime mở vì bản này chưa chuyển vùng DRAFT sang gameplay.
- Kiểm tra tĩnh 17 vùng và 42 tuyến. Lượt fixture đi sáu tuyến và chín ca Continue. Giữ trạng thái cho các lỗi chưa tái hiện trực tiếp.
- Xem [bàn giao DEV04 Final](HW_PHASER_DEV04_FINAL_WORLD.md) để biết phương thức và phạm vi kiểm thử.


### Kiểm thử tiếp hành trình từ New Game

| ID | Kết quả | Bằng chứng runtime |
| --- | --- | --- |
| MAP-BUG-003(a) | Đã sửa lối tây từ bệ Cổ Ngữ về Đầm Lầy Tĩnh Lặng. Giới hạn di chuyển cũ dừng nhân vật tại x = 3340, trước ranh giới x = 3310. Giới hạn mới lấy từ mép vùng và cho phép chân nhân vật đi qua ranh giới. | WASD trước và sau. Sau khi nạp save thật, nhân vật đi hết lối và đổi vùng sang Silent Mire. Mục (b) và (c) có phạm vi riêng. |
| DEV04-Q05-STELE | Đã sửa tương tác bia Cổ Ngữ. Callback cất cổ thư vào Journal cấp vật phẩm qua cùng hàm kiểm tra với bệ thờ. | Save cũ đã cất cổ thư có 0 mảnh. Đọc lại sau sửa có 1, lặp lại vẫn có 1. |
| DEV04-WARDEN-EAST | Đã sửa giới hạn x phía đông của Miếu Chuông. Đấu trường dùng mép phải của bản đồ và collider biên, thay cho mốc x = 4650 chặn ngoài tầm đài lửa x = 4720. | QA cùng điểm xuất phát và cùng thao tác. Trước sửa dừng ở x = 4650, đài tắt. Sau sửa tới x ≈ 4695 và phím E thắp đài. Cả ba trụ pha một và ba đài pha hai phản hồi qua điều khiển trong bản kiểm thử. |
