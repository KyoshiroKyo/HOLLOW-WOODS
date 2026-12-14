# WDN-03B-R1 · Kết quả QA

**Baseline `ad0565d` · V3.2 Original · Chờ Owner duyệt chuyển động**

| Hạng mục | Kết quả |
|---|---|
| Turn | Đã dựng và rà 24 clip, mỗi clip 13 frame ở 20 FPS sprite. 312 frame, 48 điểm đầu/cuối khớp pixel với Idle theo từng hướng. |
| Lớp hình | Dùng 12 tổ hợp form và góc chéo. Thân và cổ chiến mã chuyển riêng, chân/vó chuyển tải theo từng nhịp, áo choàng và Linh Hỏa theo các điểm neo. Các pose giữa chỉ dùng trong Turn. |
| Lỗi thấy khi xem frame | Đường viền đầu ngựa chồng ở góc Nam chéo. Đã tách mảng ngực và cổ, đưa hai chất liệu đầu về cùng một neo. Contact sheet và video dùng bản đã dựng lại. |
| Atlas và dữ liệu neo | Ghép atlas độc lập trùng cả RGBA với 312 frame. 13 trang mới, 72 trang cũ giữ theo SHA-256. Kiểm tra điểm tựa, grip, saddle, crown, bóng, clipping và pixel trắng rời. |
| Bảo toàn | 152 clip ngoài Turn giữ nguyên metadata, điểm neo và PNG theo SHA-256. Gói WDN-03A và WDN-03B khớp SHA-256 đã bàn giao. |
| Motion regression | Đối chiếu Run, Gallop, Sword Attack, Spear Attack và Dismount hướng Tây qua contact sheet và video WDN-03A/03B đã có. Không phát hiện lỗi cần sửa trong năm clip đã so. |
| Lỗi runtime | Ở baseline, J bấm một lần giữa Turn bị bỏ khi clip còn khóa. R1 giữ lệnh tối đa 550 ms và xóa khi Esc hoặc đổi form qua giao diện. Đã thử J và X giữa Turn. |
| Sandbox | Dùng phím thật với Playwright trong Chromium. Đã đi, chạy/gallop, dừng và đổi hướng liên tục ở ba form, đánh kiếm/thương, Guard, hủy bằng Esc hai phía mốc đổi hướng và hai phía handoff. Giữ W trong cú chém vẫn giữ hướng tại mốc chạm rồi xoay khi thu đòn xong. |
| Dismount | Dùng X ở bốn hướng. Mỗi lượt ghi nhận rider rời yên và đúng một ngựa sau chuyển dạng. |
| Timeline | 30 ca ở 30/60 FPS mô phỏng, gồm 24 Turn, 4 Dismount và 2 đòn hướng Tây. Marker vẫn phát một lần khi phải tiến qua nhiều frame. |
| Render | Không ghi nhận lỗi trang hoặc request 4xx khi chạy QA. Mẫu FPS trong gameplay Chromium chạy headless khoảng 50–60 tại 0,80×. Đây là số đo ở lượt quay hiện tại. |

Tất cả 24 clip Turn đã được dựng, kiểm tra kỹ thuật và xem trên contact sheet. Ba video đã được mở thử bằng trình phát Chromium. Bằng chứng gameplay dùng phím gửi vào sandbox. Khâu chọn form và hướng đầu dùng giao diện để thiết lập từng ca. Video Before/After dùng bộ xem sprite với hai tốc độ gốc.

Các pose góc chéo tái dựng từ lớp V3.2 Original đã duyệt ở hướng chính. Các mảng giáp có đổi nét khi chuyển phối cảnh và cần Owner đánh giá trực tiếp. Kết quả kỹ thuật chưa thay cho duyệt mỹ thuật. Tỷ lệ 0,80× là mặc định phát triển.
