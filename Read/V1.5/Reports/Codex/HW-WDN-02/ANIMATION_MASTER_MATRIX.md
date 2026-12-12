# Animation Master Matrix · Chuẩn bị WDN-03

**Hồ sơ đầu vào, chờ lệnh WDN-03.** Mỗi clip cần đủ hướng, root và attachment key theo frame, layer order, alpha, trim và marker. 3 idle R7 hiện chỉ là candidate một frame. Chín tư thế cần art nguồn, thời lượng và FPS dưới đây là điểm bắt đầu review.

| Form | Bốn hướng và đầu vào | Nhóm clip sau khi được duyệt | Neo và marker kiểm |
|---|---|---|---|
| Mounted | N/S/E thiếu layer. W tĩnh R7 | Idle 8, walk 10, trot/gallop 12, turn/rear, stop, spear windup/contact/recovery, hurt, handoff | Chia sẻ clock Rider/Warhorse, hooves/ground, saddle/rider seat, spear grip. Markers chân/impact/handoff |
| Dismounted | N/W/E thiếu layer. S tĩnh R7 | Idle 8, walk 10, run 12, turn, guard, roll, sword I–III, hurt, recovery, kneel, defeat | Foot/ground, crown, blade grip, thứ tự tay/kiếm theo pose; contact và recovery |
| Spectral Warhorse | N/S/E thiếu layer. W tĩnh R7 | Idle, walk, trot, gallop, turn, rear, stop, retreat/fade | Hoof/mane/tail/saddle giữ cùng hợp đồng Mounted khi dùng chung horse. Check duplicate body qua handoff |
| Equipment và Soulfire | Hai vũ khí thí nghiệm chỉ một góc, motion chưa có | Dawn/Idle FX, movement, recognition, attack, fade | Chọn vfx có anchor riêng, giữ silhouette và không clip. Markers audio tách gameplay |

Lát cắt đầu tiên sau phê duyệt nên chốt idle đủ bốn hướng của một form và so lại tỷ lệ với Meliodas, Vaelen, Mordric. Sau đó làm locomotion và một handoff để kiểm điểm neo ở tốc độ thực. Mục tiêu kỹ thuật tham chiếu của V3.2 là walk 12–16 FPS, run/gallop 16–20 FPS, chuyển dạng/VFX 20–24 FPS. Không dùng mốc thử để tự suy ra balance hoặc cơ chế gặp boss.
