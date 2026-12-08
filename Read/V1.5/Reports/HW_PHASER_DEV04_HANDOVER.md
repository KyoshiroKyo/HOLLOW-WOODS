# HW-PHASER-DEV04 · Bàn giao Windows

## Nội dung đã triển khai

Bellhollow, Fog Crossing, Outer Woods và Crooked Path dùng nền và collider biên Tiled. Bellhollow có lối tới Edda và cổng nam rõ hơn, giếng quảng trường chỉnh sửa được trong Tiled và nồi Neris có điểm tương tác riêng. Outer Woods có lớp suối riêng. Crooked Path giữ đường và mốc tiến trình hiện hành với nền sẫm hơn.

13 khu vực còn lại có bản Tiled dự thảo và ảnh toàn cảnh. Các vùng đó tiếp tục dùng runtime cũ. Bản danh mục ghi trạng thái của từng bản đồ.

## Kiểm thử

TypeScript, verify:data 15/15, build, P2Game validator 23/23, Save Schema 3 và bốn tình huống Continue từ dữ liệu DEV03-R2 đều đạt. Launcher Windows chạy được trên localhost, nạp đúng build DEV04 và trả bản đồ .tmj với kiểu application/json. Lượt đầu vào game bằng chuột rồi đi bộ từ Fog Crossing qua cổng tây có 0 lỗi HTTP và console.

Video ghi lượt đi Fog Crossing, Bellhollow, Outer Woods và một lượt Garth mở cổng Đông để vào Crooked Path. Có bốn video so sánh với DEV03-R2. Kiểm thử toàn bộ hành trình cuối game, boss, các cổng cuối và các vùng fallback còn chờ. Video 07 ghi phạm vi đầu game.

## Mở bản bàn giao

Giải nén ZIP vào thư mục mới. Chạy PLAY_HOLLOW_WOODS_DEV04.bat. Mở TILED_PROJECT/HOLLOW_WOODS.tiled-project trong Tiled 1.12.2 để chỉnh bản đồ. World View dùng HOLLOW_WOODS.world. Save thử nghiệm nằm ngoài gói phân phối.

Tài liệu Terrain Set của Tiled 1.12.2. [Using Terrains](https://doc.mapeditor.org/en/stable/manual/terrain/)
