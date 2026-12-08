# DEV04 World Reforge Expansion

## Phạm vi bàn giao

- 17 bản đồ mở được bằng Tiled 1.12.2, gồm 12 bản dùng trong runtime và 5 bản nháp thuộc vùng khóa. 17 ảnh toàn cảnh là bản render editor của nền và lớp map. Ảnh gameplay có thêm thực thể, hiệu ứng và giao diện.
- Các vùng chuyển sang Tiled trong đợt này gồm Deep Forest, Whispering Clearing, Silent Mire, Ancient Rune Puzzle, Broken Bell Shrine, Bell Workshop và Root Cellar. Nền hai vùng con lồng nhau được ghép với vùng cha trên cùng canvas. Bộ dựng ưu tiên map Tiled cho nền và collider tĩnh, giữ các điểm neo và thực thể nhiệm vụ. Lớp đường tại biên Crooked Path, Silent Mire và Shrine dùng atlas dirt hiện có.
- Các loài trung lập giữ phản ứng né tránh. Hiệp sĩ thường phát hiện ở 48 px khi canh gác ban ngày và có thể bị kích động khi trúng đòn. Kỵ binh ban ngày phòng vệ ở 60 px trong tuyến tuần tra. Hộ vệ Mordric dùng hành vi canh boss cũ. Sói Xương, Quạ Bóng Tối và Bóng Mắt sương xuất hiện lúc DUSK/NIGHT và rút khi đổi sang DAY. Listener và điều kiện boss giữ theo thiết kế hiện có.
- Điểm cục bộ (780, 280) của Behemoth được đổi sang tọa độ thế giới. Vì kết quả ban đầu nằm trong Ancient Rune Puzzle, hệ thống tìm vị trí trống thuộc đúng Silent Mire. Lượt thử thấy boss tại khoảng (3708, 380), 160 HP.

## Kiểm thử

| Nội dung | Kết quả |
| --- | --- |
| Sinh thái | Crooked Path ghi nhận Fallen Knight canh gác ban ngày. Sói Xương, Quạ Bóng Tối và Bóng Mắt sương về đúng vùng và rút khi sang DAY. Outer Woods so sánh ngày và đêm ở cùng khu vực. Quái vật nằm ngoài vòng bảo hộ trong lượt kiểm tra đêm tại trạm lửa của Sir Vaelen. |
| Chuyển vùng | Dùng phím đi từ Crooked Path tới Deep Forest và Silent Mire, Deep Forest tới Whispering Clearing, Silent Mire tới Ancient Rune Puzzle, Sanctuary Farm tới Root Cellar và Outer Woods tới Bell Workshop. Đi hai chiều Silent Mire và Shrine với trạng thái đấu trường đã hoàn tất. |
| Sir Mordric | Kế thừa video tái hiện lỗi hộ vệ, trận thắng, hội thoại và Continue của checkpoint b236b87. Đợt này xác nhận bước giao SQ08 với Sir Vaelen qua giao diện từ trạng thái đã hạ Mordric. Cả ba mục hoàn tất, nhận một Bùa Hộ Thân, ký ức lên giai đoạn 3. |
| Shadow Behemoth | Đánh tại điểm sinh cảnh mới bằng phím và chuột. 160 xuống 0 HP, nhận một Tinh Chất. Mỗi lượt ghé Silent Mire có thể có một encounter theo quy tắc hiện tại. |
| Mire Warden | Dùng Giáo Sắt phá ba trụ và đánh boss từ 500 về 0 HP, dùng Thuốc Đắp Thảo Mộc từ túi đồ QA trong trận. Cấp đúng một di vật. Nhánh phong ấn theo bằng chứng hồi quy trước. |
| Save và Continue | Tám ca mở bằng nút Continue trên build production từ fixture DEV03-R2 Schema 3. Bốn ca có vị trí tại vùng vừa chuyển sang Tiled, ba biến thể kiểm tra vị trí va chạm, ngoài map và vùng khóa, một ca Bellhollow lưu hợp lệ. |
| Windows | Chạy PowerShell của launcher trên localhost. Bản 1.6.1 đọc được 12 map Tiled, MIME của .tmj đúng, New Game và di chuyển từ Fog Crossing hoạt động. |
| Kiểm tra kỹ thuật | TypeScript, production build, data 15/15, P2Game 23/23, quest và ending A07 23/23, Save Schema 3 và Tiled export. |

Những lượt kiểm tra sâu dùng QA để chuẩn bị cờ mở cửa, vị trí tiếp cận, thời điểm hoặc trang bị. Di chuyển qua biên, tương tác hội thoại và gây sát thương trong video dùng phím hoặc chuột. Lượt đấu Warden đặt người chơi gần từng trụ để thử cơ chế phá khiên trước phần chiến đấu.

## Giới hạn

- Abyssal Chasm, Drowned Mire Depths, Whispering Grove Sanctum, Sunken Crypt Ruins và Veil Origin Cavern vẫn là vùng Pending. Biên và môi trường của chúng mới có chứng cứ bản đồ Tiled.
- Bảng kiểm thử bao phủ các tuyến và tương tác nêu ở trên. Chưa đo tải dài hạn của texture, particle và audio hoặc chơi trọn tuyến từ New Game tới từng Ending.
- Validator vẫn báo 6 tệp media lịch sử chưa được tham chiếu. Các báo cáo Mordric, độ phủ TILED-01 và DEV03-R2 tiếp tục là chứng cứ gốc.

Gói Windows, video, ảnh và telemetry nằm ở G:/HOLLOW_WOODS_AUDIT/PHASER_DEV04/EXPANSION.
