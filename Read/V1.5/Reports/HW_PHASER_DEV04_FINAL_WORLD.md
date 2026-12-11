# HW-PHASER-DEV04-FINAL — Bàn giao World Completion

Bản Phaser 1.6.1 phát triển từ GitHub main 60fcfce. Mã R20 và bằng chứng R1–R20 tiếp tục là baseline. Worktree Final giữ riêng với checkout gốc và không được đẩy lên GitHub.

## Phạm vi bản đồ

12 phân khu hoạt động tiếp tục dùng Hybrid Tiled. Đã biên tập năm bản nháp Abyssal Chasm, Drowned Mire Depths, Whispering Grove Sanctum, Sunken Crypt Ruins và Veil Origin Cavern bằng nền, gạch và sprite đã có. Mỗi bản có đường, lớp nền riêng, cảnh quan và các lớp tham chiếu để sửa trong Tiled. Lớp cổng, va chạm và điểm tương tác của năm bản được đối chiếu với dữ liệu vùng hiện hành. Khóa pending_construction vẫn áp dụng. Các bản nháp có địa hình và bố cục để duyệt, phần tương tác chính thức và playtest khi mở cổng còn chờ thiết kế được phê duyệt.

Mở HOLLOW_WOODS.tiled-project trong reference/tiled/world-reforge. Ảnh toàn cảnh của 17 vùng là kết quả raster Tiled, không bao gồm NPC, camera hay ánh sáng runtime.

Journal và Bản đồ Thế giới dùng cùng trạng thái khám phá. Journal bỏ node dự kiến the_depths và báo 1/12 khi bắt đầu ở Fog Crossing. Bellhollow được tính khi thực sự tới làng. Các lưu cũ tiếp tục đọc bằng Save Schema 3.

## Bằng chứng chơi và kiểm thử

| Loại | Phạm vi đã xác minh |
| --- | --- |
| Natural gameplay | New Game, Fog Crossing → Bellhollow, tương tác Edda và Neris, Bellhollow ↔ Outer Woods, nói chuyện Garth để mở Cổng Đông, đi vào Crooked Path, Bản đồ Thế giới, Journal và Inventory. Có video và log. |
| Fixture trên production | Bốn ca Continue Schema 3, gồm tọa độ hợp lệ, trong collider, ngoài bản đồ, vùng chưa mở. Năm ca tiếp tục từ tọa độ vùng DRAFT trả người chơi về vùng hợp lệ, kể cả khi có cờ mở cũ. Mordric từ biệt, frame 71, chuyển thành một NPC, chỉ cấp một huy hiệu, thoại ký ức và Continue. Fixture Mordric chủ động đặt trạng thái combat để xác minh hồi quy. |
| Fixture QA | Listener hù lần đầu trừ 30% Tinh Thần, lần hai đánh trừ 15% Sinh Lực nếu trúng rồi rút, tiếp tục săn ban đêm, kiểm tra né và Continue. Shadow Behemoth hạ bằng phím và chuột, nhận một Tinh Chất Bóng Tối. Mire Warden đi từ 500 xuống 0 HP sau khi phá ba trụ, dùng thuốc hồi máu và đánh bằng phím chuột, nhận một di vật. Fixture đặt người chơi cạnh trụ trước từng lượt phá. Sáu lượt đi qua cổng từ fixture xác nhận Crooked Path → Deep Forest → Whispering Clearing, Sanctuary Farm → Root Cellar, Outer Woods → Bell Workshop và Silent Mire ↔ Shrine. |
| Static validation | 17 bản đồ, 42 tuyến khai báo, điểm đến trong vùng, tài nguyên Tiled và dữ liệu bản nháp. TypeScript, verify:data 15/15, Save Schema 3, A07 23/23, P2Game SDK 31/31 và production build. Launcher PowerShell xác nhận HTTP 200 cho game, TMJ và Binary Motion preview, có header Save bridge. |
| NOT TESTED | Lượt New Game hoàn chỉnh tới Ending. Chưa đi thực tế qua đủ 42 tuyến, năm draft vẫn khóa. Chưa xác minh mọi kiểu Ending bằng điều khiển trong trận. |

## Bug Register

| ID | Trạng thái đợt này |
| --- | --- |
| MAP-BUG-005 | Journal đã sửa node cũ và đồng bộ trạng thái khám phá. Playtest New Game xác nhận Journal 1/12 và bản đồ ở Crooked Path. Bản đồ runtime hiển thị 12 vùng đã triển khai theo trạng thái khám phá. Hạng mục năm vùng khóa chưa đóng. |
| MAP-BUG-008 | Đã kiểm tra Journal trước và sau khi vào Bellhollow. Số vùng khám phá dùng chung quy tắc với bản đồ, dữ liệu save cũ tiếp tục tương thích. |
| MAP-BUG-010 | Hoàn thiện cảnh quan cho năm draft trong Tiled. Trạng thái runtime vẫn mở trong Bug Register vì chưa xuất bản các draft vào game. |
| HW-H4-03-AUDIT, MAP-BUG-001/002/006/009/011 | Giữ các trạng thái lịch sử. Đối chiếu dữ liệu map và không chuyển sang PASS cho cổng hoặc lỗi hình ảnh chưa đi và quan sát trực tiếp. |

## Bảy assertion V15 trên R20

| Bộ test | Assertion | Đối chiếu |
| --- | --- | --- |
| V15-42 | Warden va chạm ở 48 px | Test cũ. Runtime hiện dùng 65 và điều kiện hồi giữa các lần gây sát thương. |
| V15-42 | Hồi sinh tại (2360,720) | Test cũ. Checkpoint chuyển về trạm Vaelen ở Outer Woods (1420,710). |
| V15-46 | Boss 100 HP | Test cũ. BalanceConfig đặt Mire Warden 500 HP. |
| V15-46 | Tương tác trụ 100 px | Test cũ so với bán kính runtime 75. Chưa đo lại cảm nhận tương tác trong lượt này. |
| V15-47 | Rút 3,5 HP mỗi 1,5 giây | Cơ chế giữ nguyên. Hằng số đã chuyển sang BalanceConfig. |
| V15-47 | Kiểm tra cờ boss bằng chuỗi cũ | Điều kiện vẫn là trận đang hoạt động ở Broken Bell Shrine, nhưng dùng biến currentZone. |
| V15-47 | Đỏ thẫm tại Sanity 0 | Test cũ so với bảng màu Classic Sanity và chống nhấp nháy BUG-023. |

Các kết luận về assertion dựa trên đối chiếu mã và lần chạy baseline. A11 giữ OPEN. Binary Motion có launcher preview riêng.

