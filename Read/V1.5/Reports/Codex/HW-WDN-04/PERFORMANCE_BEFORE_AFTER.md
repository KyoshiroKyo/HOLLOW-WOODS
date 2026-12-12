# WDN-04 · Performance Before/After

## Luồng Windows DEV04

Cùng máy, Chrome headless và máy chủ loopback, ba lượt trên mỗi bản. Đây là trung vị thời gian tới điểm sẵn sàng. Dùng cùng seed Continue Schema 3; New Game bỏ qua đoạn mở đầu bằng Space, rồi chuyển vùng bằng WASD.

| Phép đo | DEV04 `913077b` | Windows WDN-04 |
|---|---:|---:|
| Main Menu cold | 0,565 s | 0,529 s |
| Main Menu warm | 0,374 s | 0,354 s |
| New Game | 2,813 s | 2,800 s |
| Continue | 3,429 s | 3,393 s |
| Fog Crossing → Bellhollow | 4,661 s | 4,662 s |

Đã đối chiếu 338 file game giữa hai thư mục, khớp byte. Chênh lệch giữa các lượt là biến thiên đo, không có tuyên bố tăng tốc Boot của DEV04. Không file CHAR-006 nào nằm trong thư mục game. Dữ liệu đo ở `DEV04_913077b.json` và `WDN04_WINDOWS_GAME.json`.

## Developer Preview CHAR-006

Chrome headless WebGL 1280×720, camera 2,2×, scale 0,80×. Ba mẫu ngắn mỗi ca, không ghi video trong lúc đo. FPS là nhịp update Phaser quan sát qua đồng hồ trình duyệt. Heap là JS heap của Chrome, không phải VRAM.

| Ca | FPS quan sát trung vị | P95 / P99 trung vị | Atlas cư trú / đỉnh |
|---|---:|---:|---:|
| Mounted idle | 60,1 | 17,0 / 17,5 ms | 4 / 4 |
| Dismounted idle | 59,4 | 17,0 / 21,5 ms | 7 / 7 |
| Mounted → Dismounted | 55,6 | 36,9 / 40,6 ms | 11 / 22 |
| Scene Shutdown | Không tính FPS khi không còn scene thử | 0 atlas, 0 actor sau shutdown | 0 / 0 cư trú |

R1 DEV04 chưa có CHAR-006 nên không có A/B cùng workload cho ba form. Đối chứng có Warden của chính WDN-04 cho thấy giới hạn hai lượt đăng ký atlas mỗi khung giảm P99 chuyển dạng từ trung vị 80,0 xuống 40,6 ms. P95 tăng từ 19,4 lên 36,9 ms và ca có tính cả phần chờ thử dài thêm khoảng 110 ms. Đỉnh 22 trang tương đương 49,5 MiB RGBA ước tính. Heap đo trong scene khoảng 23–41 MB thập phân; heap có biến động GC. Phép đo chưa bao phủ GPU thật trên nhiều cấu hình hoặc workload production. Xem `WARDEN_PERFORMANCE_UNPACED.json` và `WARDEN_PERFORMANCE.json`.
