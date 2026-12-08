# HW-BOSS-CRITICAL-01

## Định danh và nguyên nhân

Dark Knight là Sir Mordric, class `HoodedKnightBoss`, content ID `HW-MON-BOSS-000002`, runtime key `boss_hooded_knight`, tại Deep Forest. Hội thoại dùng `hooded_knight_encounter_intro` và `hooded_knight_encounter_defeat`. Tuyến phụ liên quan là `SQ08_PURIFY_FALLEN` với Sir Vaelen.

Baseline `173149d`, tag `checkpoint/pre-boss-critical-01`. Kịch bản cô lập đặt người chơi tại x=2310, hộ vệ phía phải và Mordric tại x=2280. Trọng kích sang phải tâm x=2364, rộng 50 px. Nhánh cũ cộng 48 px vào bán kính kiểm tra boss, chấp nhận khoảng cách 84 px dù Mordric ở phía sau. Cú đầu trừ 26 HP cả hộ vệ lẫn boss. Các cú tiếp theo khiến boss về 0 HP, mở hội thoại, trao Huy Hiệu và despawn khi người chơi chưa đánh về phía boss. Nhánh phản đòn cũng tính boss chỉ theo bán kính chung.

## Bản sửa

Đòn vũ khí kiểm tra hướng và giao với Arcade Body riêng của từng boss. Tuyệt kỹ diện rộng vẫn có thể trúng nhiều mục tiêu thực sự nằm trong vùng tác động. Phản đòn giữ tham chiếu đến thực thể gây đòn, nên đỡ hộ vệ chỉ làm giảm HP boss nếu đòn của chính boss là đòn được đỡ. Mordric phát sự kiện kết trận một lần ở 0 HP và hiệu ứng fade theo đúng hội thoại kết trận.

Mire Warden chỉ hoàn tất nếu HP về 0 hoặc đạt đủ ba nấc phong ấn. BossEncounterSystem làm nguồn duy nhất của phần thưởng và cờ thắng. Shadow Behemoth mỗi lần ghé khu vực tạo một trận. Hạ boss trao một lần vật liệu cho trận đó. Các chỉ số HP và dữ liệu canon giữ nguyên.

## Chứng cứ

| Boss | Kiểm tra |
| --- | --- |
| Sir Mordric | Before tái hiện sát thương, đầu hàng, trao vật phẩm và despawn sai. After hạ hai hộ vệ, Mordric còn 300 HP, 0 sự kiện thắng và 0 Huy Hiệu. Lượt AI trực tiếp mở lời giới thiệu, kích hoạt Vaelen một lần, đánh boss về 0 HP và hoàn tất hội thoại. Continue Schema 3 giữ đúng một Huy Hiệu và cờ thắng. Quay lại Deep Forest qua công cụ QA giữ boss đã hạ. |
| Mire Warden | Hồi quy runtime xác minh 500 HP, chặn kết trận sớm, phase 2 ở nấc 2 và thắng hợp lệ ở nấc 3. Lượt chơi đầu phá ba trụ, phá khiên và đưa boss xuống 210 HP trước khi nhân vật gục. |
| Shadow Behemoth | Tái hiện entity đang dùng tọa độ (780, 280) ngoài Silent Mire. Lượt chiến đấu bằng phím và chuột chủ động đặt boss vào trong khu vực QA, đánh về 0 HP và nhận đúng một Tinh Chất. Hồi quy runtime kiểm tra phần thưởng và việc boss không tự xuất hiện lần hai trong cùng lượt ghé. Đường tiếp cận từ spawn nguyên gốc còn chờ. |

TypeScript, build, verify:data 15/15, Save Schema 3, boss runtime 17/17 và quest/ending A07 23/23 đã chạy đạt. Script A06-R1 dừng khi Phaser stub thiếu GameObjects; kết quả độc lập của script đó còn chờ. Lượt Mordric kiểm tra tiến trình đến cờ thắng và Continue. Bước giao nhiệm vụ SQ08 cho Sir Vaelen vẫn cần một lượt riêng bằng giao diện. Các save đã lưu cờ thắng trước hotfix được giữ nguyên vì cờ hiện tại không phân biệt được trận thắng hợp lệ với lỗi cũ.

Video và telemetry nằm trong G:/HOLLOW_WOODS_AUDIT/HW_BOSS_CRITICAL_01.
