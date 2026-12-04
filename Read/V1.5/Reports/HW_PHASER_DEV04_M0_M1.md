# HW-PHASER-DEV04 · M0–M1

## Bàn giao

DEV03-R2 hoàn tất ở `8c0e6b6`, tag `checkpoint/post-phaser-dev03-r2`. Nhánh DEV04 tách từ commit này. Worktree TILED-01 ở `41de83f` và chứa prototype chưa commit. Bản DEV03-R2 Windows, save và worktree cũ được giữ nguyên.

Đã tiếp nhận báo cáo và chứng cứ QA-01, QA-02 và TILED-01. QA-02 xác nhận OR Gate, cảnh Edda, hai chiều lối nam và Continue Schema 3 trên bản DEV03-R2. Playtest DEV04 dùng browser context riêng từ New Game.

## Quyền sở hữu bản đồ

| Thành phần | Nguồn đang dùng |
| --- | --- |
| Nền Bellhollow và collider biên tĩnh | Bản đồ Tiled trong public/assets/maps/world-reforge |
| Cảnh vật, footprint của đạo cụ, ánh sáng và bờ chuyển tiếp | WorldBuilder đến khi chuyển theo từng nhóm |
| Zone ID, NPC, spawn, quest, tương tác, cổng, sự kiện, Save Schema 3 | Dữ liệu và hệ thống gameplay hiện hữu |

Bề mặt Bellhollow kết thúc ở y=560, nơi nền Sanctuary Farm và Outer Woods bắt đầu. Fog Crossing và vai rừng tây nam kết thúc ở x=480. Các dải chuyển tiếp vẫn có depth riêng. Vùng gameplay và tọa độ giữ nguyên. Khi thiếu dữ liệu Tiled hợp lệ, WorldBuilder dựng nền và collider biên từ nguồn cũ.

Nền Tiled M1 giữ hình ảnh DEV03-R2 làm mốc so sánh. Tiled 1.12.2 đã xuất JSON lại từ tệp nguồn. TypeScript, build, verify:data 15/15, Save Schema 3, so sánh 326 collider tĩnh và đường đi Fog Crossing tới Bellhollow bằng bàn phím đều đạt. Chứng cứ chạy ở PHASER_DEV04/m1-playtest.
