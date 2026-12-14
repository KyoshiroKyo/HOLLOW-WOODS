# V3.2 Original · Chuẩn mỹ thuật duy nhất

Áo giáp thép đen với hoa văn đồng cổ. Áo choàng ngoài đen, trong đỏ rượu, giữ mật độ rách và khối áo qua góc quay. Cổ giáp trống. Crown là ngọn lửa hữu cơ bất đối xứng, có nhánh chính và hai nhánh nhỏ, lõi vàng xanh; giữ khoảng âm, tránh hình sọ/mũ hoặc tượng lửa đều nhánh. Chiến mã đen, giáp đồng, bờm và đuôi là Linh Hỏa, ánh vó nhỏ và vẫn thấy khớp. Form I dùng Soul Spear, Form II Soulfire Black Sword. Từ chối Reaper V3.3, lưỡi hái, artwork thay thế Vaelen/Mordric/Fallen Knight/Dread Horseman và Binary thay Crown. Linh Hỏa tham chiếu `#379744` và lõi `#A3EF64`, giáp `#15171E`, thép `#343C52`, đồng `#AD8950`.

Ba sheet refined RGBA 1254×1254 khớp byte giữa ZIP Lore và bản Original được gói trong R7. Contact sheet hiển thị đúng 12 hướng bằng cách đọc ô 627×627 nguyên pixel. S/N/W/E là quy ước vị trí ô của nguồn. Có 9/12 ô chứa pixel alpha khác 0 tại viền ô, nhiều pixel bán trong suốt. Cắt góc tư chỉ phục vụ review. Để tạo atlas phải tách sprite rồi đo biên/chất lượng alpha cùng HW–Design; không suy ra chân/móng từ bbox gồm vũ khí, lửa hoặc pixel sót trong ô.

| Đối chiếu | Dismounted South | Mounted West | Warhorse West |
|---|---|---|---|
| Canvas R7 | 128×128 | 160×160 | 160×160 |
| Root pixel, hệ top-left | 64,119 | 80,146 | 80,146 |
| Thân, bbox inclusive | [28,34] đến [97,118] | Rider [77,37] đến [147,116]; horse [20,48] đến [130,145] | Horse [20,48] đến [130,145] |
| Neo chính bổ sung | Crown 63,36; tay 34,64 | Crown 93,39; tay 81,65; yên 94,95; bờm 49,61; đuôi 126,96 | Yên 94,95; bờm 49,61; đuôi 126,96 |
| Alpha | Body chỉ 0 hoặc 255. Composite có 104 pixel bán trong | Body riêng chỉ 0 hoặc 255. Composite có 753 pixel bán trong | Body chỉ 0 hoặc 255. Composite có 753 pixel bán trong |

Meliodas được đo trực tiếp từ `meliodas_locomotion` tại baseline. Frame `armed_idle_*_0` 64×64, alpha nhị phân và bounding height 30–31 px, hàng cuối có pixel ở y=62. Runtime base scale 1.5, origin (0.5,1), nearest. R7 body bộ chiến cao 85 source px ở 1×; số này khoảng 2,7–2,8 lần Meliodas theo source pixel (khoảng 1,8–1,9 lần khi riêng Meliodas áp scale 1.5). Đây là căn cứ hiệu chuẩn, chưa chốt scale vì dáng, pose và lớp khác nhau. Bộ chiến và chiến mã có mép canvas thoáng ở ba composite R7 kiểm tra. 128 và 160 là ứng viên kỹ thuật. Giữ nearest-neighbor; nghiệm thu 1×, 2.2× camera và 4×, đặt chung ground, test silhouette và ảnh theo hướng trước khi quyết canvas.

R7 giữ lỗi fidelity được ghi ở QC nguồn: Crown hơi trang trí, West thiên phải, bờm cao, đuôi cuộn dày, độ sáng vó có thể thấp. Lớp R5 giữ nghiên cứu trang bị và grip, không làm art chuẩn. R7 chưa đủ để duyệt 12 hướng, hoàn thiện tỉ lệ hoặc dùng trong game.
