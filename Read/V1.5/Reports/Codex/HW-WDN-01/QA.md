# WDN-01 · Hồ sơ QA và dừng bàn giao

| Mốc | Kết quả kiểm chứng |
|---|---|
| M0 | Root `G:/HOLLOW WOODS` ở `913077b64777b1ffa6d08edc7f84f8b2a9197cfd`. `origin/main` ở `60fcfce293a71be91a8597b19a774310fc296996`. Hai mục untracked về Review tồn tại trước, đã bảo toàn. Branch riêng `codex/phaser-dev05-wdn-01` trong worktree đã gắn vào chat. Backlog cold-start DEV04 ghi trong WDN_02. |
| M1 | 1.496 file thu hồi, 522 SHA-256 duy nhất. Ba sheet refined original hash trùng bản R7. 8/8 PNG Soulfire R7 trùng Git. Manifest ghi nguồn và SHA-256. |
| M2 | 12 pose tham chiếu mở được; 23 PNG gồm R7 composite/layer xác minh hash với manifest nguồn; có 3 candidate lắp lớp và 4 frame runtime Meliodas để đối chiếu. Ảnh 1254×1254 và pose crop chỉ dùng duyệt hình. W01/W02 chờ nghiệm thu. |
| M3/M4 | Bản đề xuất tám chương, thoại A/B/C và Journal. Đọc Game Bible, Design Handover, Lore, quyết định Canon, các scene/quest/identity ở checkpoint. Chưa QA natural gameplay với tuyến mới, vì nó mới ở hồ sơ. |
| M5 | Tiled CLI export JSON và tmxrasterizer thành công với map 40×28 ô. Kiểm lưới đạt 7 mốc có đường đi và 2 trục charge sạch. Chưa playtest arena trong game. |
| M6 | Mô phỏng 30/60 FPS cùng thứ tự marker, được kiểm với delta dài, seek, loop, cancel và dữ liệu lỗi. Chrome kiểm 19 ảnh, handoff visual và hủy/tạo lại Phaser, không có request ngoài loopback. Art gốc tĩnh, chưa test clips sản xuất và giải phóng cache nhiều scene. |
| M7 | Gói bàn giao nội bộ và hướng WDN-02. Chờ Owner phê duyệt Lore và Art. |

**Phạm vi kiểm** gồm phân tích file, Chromium prototype và kiểm lưới Tiled. Scope WDN-01 giữ `src/`, `public/`, `reference/tiled/`, Save Schema 3, bản Windows và DEV04 baseline. Cả năm vùng DRAFT giữ khóa. W07 và Gate C/D khóa; nhánh Git và artifact ở local.

**Chưa xác minh** gồm quyền sản xuất/phân phối asset, chín idle để đủ bộ layer bốn hướng cho ba form, portrait V3.2 riêng, clip animation, atlas hoàn chỉnh, camera/scale W02 và cân bằng encounter thật.
