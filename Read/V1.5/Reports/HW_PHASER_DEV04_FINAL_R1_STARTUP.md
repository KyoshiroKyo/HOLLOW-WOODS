# DEV04 FINAL R1 — Startup optimization

Baseline c9cc9ff. Bản Windows trước R1 và dữ liệu save của người chơi được giữ nguyên. Các thao tác lưu và nạp trong benchmark dùng hồ sơ Chrome thử nghiệm riêng.

## Nguyên nhân và thay đổi

- Trên thư mục gốc, Vite báo sẵn sàng sau 2,50 giây. Mẫu tái hiện lên Phaser sau 33,32 giây và vào menu sau 78,44 giây. GameConfig nhập trước các scene gameplay. PreloadScene chờ 12 tệp Tiled cùng texture, atlas và audio của cả hành trình.
- R1 khởi động BootScene với tài nguyên của menu và phần mở đầu. Các scene gameplay được tải động sau khi menu xuất hiện. Bộ tải gameplay chạy song song với đoạn mở đầu và hiện tiến trình khi người chơi chọn bỏ qua hoặc Continue.
- Vite giữ noDiscovery của cấu hình local và tạo cache Phaser đã minify. Nhóm âm thanh theo vùng dùng lại bộ tải theo nhu cầu của AudioManager. Sáu sheet và sáu animation Warden được tải khi tới gần Miếu Chuông. Encounter đợi đủ asset trước khi tạo boss.
- Startup Windows giảm từ 310 xuống 47 yêu cầu trong mẫu cold đầu của từng bản. Chrome trace ghi 586 sự kiện Decode Image với 0,80 giây cộng dồn trước R1 và 29 sự kiện với 0,05 giây sau R1. Số cộng dồn này khác thời gian chờ thực của người chơi.

## Benchmark

Đơn vị giây. Mỗi ô là trung vị (min–max) của ba lượt. Cold dùng hồ sơ Chrome mới, warm tải lại trong cùng hồ sơ. Continue nạp cùng một bản lưu Schema 3 tại bệ Cổ Ngữ. New Game dùng phím Space bỏ qua đoạn mở đầu. Chuyển vùng đi thực tế từ Fog Crossing sang Bellhollow.

| Trường hợp | Dev trước | Dev R1 | Windows trước | Windows R1 |
| --- | ---: | ---: | ---: | ---: |
| Cold startup | 7,55 (7,36–9,64) | 0,81 (0,73–70,06) | 4,69 (4,13–4,99) | 0,72 (0,60–0,76) |
| Warm startup | 6,76 (6,74–6,81) | 0,61 (0,61–10,87) | 4,13 (3,97–4,45) | 0,56 (0,46–0,68) |
| New Game | 1,41 (1,29–1,63) | 3,77 (3,77–3,93) | 1,32 (1,28–1,63) | 4,37 (3,93–4,72) |
| Continue | 2,21 (1,89–3,29) | 4,78 (4,73–18,56) | 1,94 (1,74–2,05) | 4,59 (4,46–5,46) |
| Chuyển vùng | 4,70 (4,67–4,74) | 4,70 (4,67–4,70) | 4,73 (4,69–4,74) | 4,71 (4,67–4,74) |

Ba mẫu dev trước dùng worktree c9cc9ff với cùng thiết lập noDiscovery ban đầu. Mẫu 78,44 giây đo riêng tại thư mục gốc. Dev R1 chạy npm run dev tại G:\HOLLOW WOODS. Hai bản Windows dùng cùng phương pháp phục vụ bundle loopback để so sánh. Launcher Windows được kiểm tra riêng.

- Cold dev R1 gồm 0,73, 0,81, 70,06 giây. Mẫu chậm nhất có nhóm module kết thúc ở 39,10 giây và các ảnh menu kết thúc ở 69,52 giây. Hai ảnh menu nhỏ cùng chờ khoảng 25,5 giây. Các số đo chưa xác định được nguyên nhân của lượt phản hồi HTTP bất thường này. Lượt phụ bật npm run dev -- --force đo được 54,03 giây đến menu. Vite báo sẵn sàng khoảng 2,84 giây sau khi khởi chạy npm.
- Sau khi tách tải, thời gian tính riêng từ nút New Game hoặc Continue đến lúc điều khiển được tăng. Tổng tham chiếu bằng trung vị cold menu cộng trung vị Continue giảm từ 9,76 xuống 5,58 giây ở dev và từ 6,63 xuống 5,31 giây ở Windows.

## Hồi quy

- Typecheck, build, kiểm tra dữ liệu, Save Schema 3 và 23 kiểm tra Quest/Ending đạt. Kiểm tra bản đồ ghi 12 vùng hoạt động và 5 DRAFT khóa.
- Gameplay tự nhiên kiểm tra Meliodas và nền Tiled, đi đến Bellhollow và mở hội thoại garth_warning. QA fixture xác nhận đủ sáu animation Warden sau khi vào Miếu và thắp đài phía đông tại x ≈ 4694.
- Cả 30 lượt bắt buộc trước và cả 30 lượt sau hoàn thành. Thêm sáu lượt tải lại để thực hiện thao tác. Các hồ sơ benchmark và regression không ghi nhận lỗi JavaScript hoặc phản hồi 4xx/5xx của game.
- Phạm vi dừng ở DEV04. Năm DRAFT giữ khóa và các ngưỡng Ending dùng dữ liệu gốc.
