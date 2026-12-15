# HOLLOW WOODS V1.6.1 — Rà soát dự án và roadmap

Ngày rà soát 28/11/2026, giờ Bangkok. Phạm vi gồm nhánh Codex đang dùng, bản P2Game bàn giao, snapshot AG mới hơn, cấu trúc hệ thống, các nhiệm vụ có bằng chứng và mẫu đo tại runtime.

## 1. Đồng bộ Git và tình trạng phát hành

| Nguồn | SHA | Tình trạng |
| --- | --- | --- |
| Worktree Codex và origin/feat/v1.6-codex-development | 59e6ef21c11a38f0576ee3d4ec37bf378f969464 | Fetch thành công. Git ghi ahead/behind 0/0. |
| Nguồn của ZIP V1.6.1 đã bàn giao | 44ac91c0955cf0b9536711dc5dc1ac04292f672c | Hai mốc chênh nhau ở commit tài liệu nghiệm thu. |
| origin/feat/v1.6-competition-preview | d494aadf424737b32723aaef5740030fe854c3ed | Đi trước Codex 2 commit. Mã nguồn mới nhất của nhánh AG đã được xuất vào scratch, build và đo độc lập. |
| Thay đổi mã AG | f662edca9e7543916a0b7c742a109df2d478cad6 | Tăng Mire Warden 100 → 500 HP và bỏ sinh Shadow Behemoth ở Broken Bell Shrine. Kèm CSV và harness. |
| origin/main | 0927971ad356907ebb909ad376d7aebd70c59070 | Là tổ tiên của Codex, cách 78 commit. |

Worktree Codex giữ nguyên nhánh và mã nguồn. Snapshot AG được đánh giá riêng để Owner có thể quyết định áp dụng changeset sau khi xem kết quả QA. Các ZIP giữ nguyên nội dung. [Báo cáo gói V1.6.1 hiện có](HW_CODEX_P2GAME_V161_UPLOAD_REPORT.md) · [SHA-256 các gói local](../Evidence/HW-PROJECT-REVIEW-20261128/artifacts.json).

## 2. Kiến trúc và tác động của các commit gần đây

| Phân hệ | Luồng hiện hành | Nhận xét |
| --- | --- | --- |
| Startup, dựng hình và UI | main → Boot / Preload → MainMenu / Prologue → GameScene + UIScene. Vite tạo app và vendor chunk. | Cổng ready của SDK nằm sau startup. Cần đo cold start riêng trong iframe vì đường chạy local dùng fallback SDK. |
| World và interaction | zones.json → WorldBuilder + ZoneConnectionRegistry → WorldGatingSystem → GameScene. SafeSpawnResolver kiểm hộp chân, collider và bounds. | Đã có phòng vệ khi vào vùng pending, chuyển vùng và nạp save. Nhiều đường chuyển vùng và tương tác vẫn tập trung trong GameScene. |
| Combat và ecology | BlackKnightPlayer phát hitbox. GameScene định tuyến tới WildlifeSystem và encounter. Mire Warden có entity cùng lớp điều phối phong ấn. | HP hiển thị, phạm vi sinh và teardown phải chia sẻ cùng hợp đồng với diagnostics. Thay số HP riêng đã gây sai số trên popup AG. |
| Nhiệm vụ, Lore, save và SDK | PlayerState giữ tiến trình. QuestSystem giải mục tiêu, IdentityRevealResolver che danh tính, SaveManager và CloudSaveService xử lý lưu cục bộ/SDK. | Schema 3 và ID tương thích là ranh giới cần giữ. Các ca đã kiểm chứng bằng fixture gồm thưởng Edda, dấu hiệu nhận diện và Continue. |
| Bản đồ và dev tools | Modal giấy da đọc vùng, gate và mục tiêu, cache một CanvasTexture. Journal giữ renderer sơ đồ riêng. Developer Mode khóa compile-time trong production. | Biểu diễn dữ liệu bản đồ đã dùng chung một phần. F9 có catalog và thực thể sống, nhưng Mire Warden dùng cặp thuộc tính HP riêng. |
| Audio và tài nguyên | PreloadScene nạp nhóm âm thiết yếu. AudioManager nạp mẫu/zone và decode Web Audio. | Audio chiếm phần lớn kích thước. Cần đo byte tải và thời gian decode theo nhóm trước khi thay định dạng hoặc preload. |

Các thay đổi gần nhất đã được đối chiếu trong Git gồm boss Dark Knight 300 HP, cổng vùng pending, MAP-02, WORLD-02-R1, đồng bộ marker QUEST-01, hồi quy INPUT/PERF, UI-LORE-01 và hồ sơ gói P2Game. Nguồn điểm vào và phân hệ nằm tại [main.ts](../../../../src/main.ts), [GameScene.ts](../../../../src/scenes/GameScene.ts), [SafeSpawnResolver.ts](../../../../src/systems/SafeSpawnResolver.ts), [SaveManager.ts](../../../../src/systems/SaveManager.ts) và [ParchmentWorldMapModal.ts](../../../../src/ui/ParchmentWorldMapModal.ts).

## 3. Nghiệm thu theo hạng mục

| Hạng mục | Phạm vi có bằng chứng | Phần còn mở |
| --- | --- | --- |
| SYNC-01/02/03, QA-MICRO, MICRO-03 | Checkpoint V1.6.0 và các merge được giữ. B07/MICRO harness 18 ca đạt trong lần rà soát. B05 và SafeSpawn harness exit 0. | Legacy Rune Charm Recovery giữ HOLD. Hosted cloud chưa xác minh. |
| Competition Smoke, INTRO-01, Release QA | Gói Codex gần nhất có Chromium 25/25 từ ZIP giải nén. Snapshot AG mới build đạt và validator local 23/23. | Portal thật, account thật và QA đầy đủ trên mạng chưa chạy trong lần này. |
| ANIM-01/R2, ANIM-RESIDUAL và INPUT-02 | Trace 1×/2×/3× trước đó và alpha/anchor trên ca bổ sung. Input event, blur/map và composition giả lập đạt ở phạm vi đã thử. | EVKey/UniKey vật lý, va chạm và knockback đầy đủ theo hướng, BUG-059. |
| WORLD-01/02/R1 và MAP-02 | Các đường đầu, workshop/cellar, save cũ ở 5 vùng pending, QA teleport và bản đồ đã có kiểm thử. Thêm hai lần đo bản đồ ở Bellhollow. | Chưa nghiệm thu tuyến chơi tự nhiên trên cả 12 vùng. Năm vùng pending chưa mở. |
| BALANCE-01-R2 và BOSS-01-R3 | Sói 30 HP và guard 100 HP trong evidence trước. Lần này thấy Dark Knight 300 HP/2 guard, Mire Warden 100 ở Codex và 500 ở AG, giai đoạn phong ấn vẫn chạy bằng handler. | Cần giải quyết chồng boss ở Codex, popup HP sai ở AG, ecology và playtest hết SQ08. Reaper chưa định danh. |
| DEV-01 | Private QA đã xác nhận registry/JSON và khóa F4/F9 production, score guard harness mới exit 0. | Bổ sung kiểm trường HP, phân khu và lifecycle boss trong diagnostics. |
| QUEST-01 và UI-LORE-01 | HUD, Journal, bản đồ đồng nhất ở tuyến đầu. A06 24/24, A07 23/23, popup Echo ở ba viewport và Continue danh tính từ bằng chứng pin theo bundle. | Các đề xuất văn bia và ký ức chờ duyệt. Cụm “biến cố xuyên thời gian” vẫn còn trong nhật ký, cần Owner/HW-Lore quyết định trước sửa. |
| AUDIO-01A/R1 và AUDIO-01B | Cue game 2,60 giây và tài liệu A/B có bằng chứng trong FIX15. Main Menu cue mới đã chuẩn bị review. | Nghe thật của Owner và chuyển nhạc menu là cổng riêng. |
| 01A/R1, 01B, CHAR-006 | Pilot và 15 frame review có hồ sơ. HW-WDN-T00 có bàn giao kiến trúc. | 01B còn review. Asset Fallen Knight phân biệt Vaelen, Marden/Satyr cần xác minh. T01 và tích hợp CHAR-006 giữ HOLD. |

Bảng FIX15 gốc ghi **1 PASS, 12 PARTIAL, 2 BLOCKED** cho 15 vấn đề Owner. Các bộ kiểm thử đạt áp dụng trong phạm vi ca đã chạy. [Bảng 15 tiêu chí](HW_CODEX_FIX15_ACCEPTANCE.csv) · [Hàng chờ và kết quả hồi quy](HW_CODEX_RELEASE_QA_CONTINUATION_REPORT.md) · [Harness mới](../Evidence/HW-PROJECT-REVIEW-20261128/harnesses.json).

## 4. Phát hiện theo ưu tiên

| Mức | Phát hiện và bằng chứng | Phạm vi và bước xử lý đề xuất |
| --- | --- | --- |
| P0 | Không tái hiện lỗi chặn startup, save đầu game hay validator trong tập bằng chứng hiện có. Hosted Portal và cloud SDK còn là cổng nghiệm thu. | Trước khi thay gói dự thi, chạy Portal thật với tài khoản QA, kiểm ready, pause/resume, local/cloud Continue và kiểm nhận điểm trong phạm vi được duyệt. |
| P1 | **Hai boss ở Broken Bell Shrine trên Codex.** Runtime sau khi dựng vùng thấy Mire Warden 100 HP và Shadow Behemoth tại (920,300). WildlifeSystem có môi trường sinh này. AG bỏ mục đó và trace chỉ còn Mire Warden tại Shrine. | Đấu trường chính và phân loại boss. Đánh giá nhập changeset có chọn lọc sau nghiệm thu. Giữ vực pending. Kiểm vị trí thực của Shadow Behemoth ở Silent Mire vì (780,280) nằm ngoài bounds x=2880…4000 của vùng. |
| P1 | **Mire Warden AG hiện 490/100 HP.** Hitbox thật giảm 500 → 490 sau khi phá ba trụ, popup vẫn ghép /100 từ GameScene.ts. | Dùng maxBossHp từ entity cho popup, đọc bossHp/maxBossHp trong F9. Theo cùng nguồn dữ liệu cho registry/ma trận vùng. |
| P1 | **Vòng đời encounter cần chốt.** AG Continue vào Shrine và chỉ khởi tạo lại 500 HP khi gọi handler. Lối ra hiện không chuyển vùng với fixture đã dùng. Fixture cưỡng bức đổi vùng cho thấy boss vẫn active ở Outer Woods. | Fixture cưỡng bức chỉ chứng minh hiện trạng cleanup, chưa chứng minh escape tự nhiên. Kiểm với cờ truy cập đúng, kích hoạt bằng E hoặc chuyển vùng thật, thoát/warp QA, chết và Continue. Đề xuất guard khu vực ở entry point và teardown dùng chung khi đổi zone nếu tái hiện. |
| P1 | **Fallen Knight/Vaelen dùng base art chung.** Loader tách texture key, FIX-19 và ma trận giấy phép chỉ ra cùng gói gốc. Chromium có Idle, Run, Attack, Hurt, Death. Walk không có clip độc lập. | Giữ Vaelen. Chờ bộ Fallen Knight phù hợp được duyệt và đánh giá đủ sáu animation, silhouette, anchor, provenance. |
| P2 | **Số đo cold start dao động lớn.** 11,65 s Codex và 25,23 s AG trong mỗi lượt, DOM đã 5,69/6,53 s. Chênh lệch chưa quy được cho hai thay đổi boss. | Lấy ít nhất năm cold run xen kẽ, kiểm loader progress/TTFB, parse JS, decode audio và P2Game SDK từng pha. Tạo ngân sách tải đầu và private bytes theo lớp máy. |
| P2 | **Tồn tại hai renderer bản đồ.** Logger và nhiệm vụ đã đồng bộ marker, JournalModal vẫn giữ mapNodes riêng cạnh renderer địa hình. | Nếu Owner muốn hợp nhất, dùng mô hình zone/label/marker chung, giữ trải nghiệm Sổ tay. Bổ sung test hai cửa mở và Save/Continue. |
| P2 | **Kho tài nguyên và benchmark hạn chế.** Audio 67,62 MiB, characters 5,77 MiB. Validator báo sáu ảnh media legacy chưa được manifest tham chiếu. | Đo asset thực tải theo zone, đời AudioBuffer, loop chất lượng và license. Dọn media legacy sau xác minh đường dùng. Thử máy RAM 8 GB và GPU tích hợp trước đặt mục tiêu. |
| P3 | **Bằng chứng/dữ liệu thay đổi theo nhánh.** CONTENT-01 ghi Shadow Behemoth chưa spawn, code và runtime hiện thời chứng minh có spawn. | Gắn SHA cho fixture và ma trận, sinh bảng ecology từ dữ liệu runtime được phép và ghi rõ build/zone. Dùng checkpoint kỹ thuật riêng với phê duyệt asset/Canon. |

[Trace Codex](../Evidence/HW-PROJECT-REVIEW-20261128/codex_runtime.json) · [Trace AG](../Evidence/HW-PROJECT-REVIEW-20261128/ag_runtime.json) · [Vòng đời AG](../Evidence/HW-PROJECT-REVIEW-20261128/ag_lifecycle.json) · [Ảnh popup 490/100](../Evidence/HW-PROJECT-REVIEW-20261128/ag_mire_hp.png) · [FIX-19](HW_AG_FIX_19_REPORT.md).

## 5. Hiệu năng và độ ổn định

Chromium headless, Windows, ANGLE D3D11 / GTX 1070 Ti, 1280×720, 12 logical CPU và khoảng 32 GiB RAM. Mỗi mẫu 180 frame, dùng cùng tuyến Fog Crossing → Bellhollow → mở bản đồ. CPU là thời gian CPU của các tiến trình Chromium chung qua hai mẫu chia thời gian đo và 12 CPU. RAM là tổng private bytes của nhóm process được CDP liệt kê, bao gồm browser và GPU process. Heap JS và VRAM là các số khác. Mỗi build chạy một lượt, local HTTP, profile riêng và fallback SDK. Cột startup đo từ Page.navigate tới MainMenu sẵn sàng.

| Build / Cảnh | FPS | P50/P95 ms | CPU toàn máy tương đương | RAM private MiB | Texture |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex / Fog Crossing | 59,95 | 16,7 / 16,8 | 8,59% | 1.419 | 526 |
| Codex / Bellhollow | 59,95 | 16,7 / 16,8 | 7,00% | 1.260 | 527 |
| Codex / bản đồ | 59,95 | 16,7 / 16,8 | 6,62% | 1.294 | 533 |
| AG / Fog Crossing | 59,95 | 16,7 / 16,8 | 7,88% | 1.419 | 526 |
| AG / Bellhollow | 59,95 | 16,7 / 16,8 | 10,90% | 1.174 | 527 |
| AG / bản đồ | 59,95 | 16,7 / 16,8 | 8,25% | 1.215 | 533 |

Thời gian từ click New Game qua thao tác Skip tới GameScene khoảng 2,13 s Codex và 2,01 s AG. Hai trace không ghi exception hoặc lỗi HTTP local. Kho runtime của ZIP Codex có **292 tệp, 83.436.850 byte giải nén, 62.448.652 byte nén**. PERF-02 sau năm vòng giữ 533 texture và p95 18,1 ms, heap giảm sau GC. PERF-01 dùng SwiftShader từng đạt khoảng 34–37 FPS phần gameplay. Kết quả 60 FPS ngắn hạn trên máy này không đại diện cho máy yếu hoặc phiên dài. [PERF-02](HW_CODEX_PERF_02_REPORT.md) · [PERF-01](HW_AG_PERF_01_PERFORMANCE_ASSESSMENT.md).

## 6. Roadmap đề xuất cho Owner phê duyệt

1. **Cổng release.** Chọn commit gói mục tiêu. Giữ nguyên gói Codex đã bàn giao trong lúc duyệt patch AG. Tiêu chí gồm Portal/SDK, save fixture, manifest, zero blocking errors và SHA từng gói.
2. **Encounter P1.** Chốt distribution rồi kiểm nhất quán HP ở popup và F9. Kiểm Deep Forest và Shrine bằng input thực, hai cận vệ, Vaelen một lần, seal/phase, cầu/đường ra, chết/Continue và phần thưởng một lần. Bảng zone theo cùng commit.
3. **Load và RAM P2.** Thiết lập profile tái lập cho GPU tích hợp và máy 8 GB. Đo tải, AudioBuffer và heap theo phiên 20–30 phút với cùng route trước thay đổi. Tối ưu tải theo zone khi số đo xác nhận, giữ chất lượng nghe và độ sắc nét.
4. **Kiến trúc và UX P2.** Ưu tiên test hợp đồng cho spawn/cleanup và dữ liệu mục tiêu. Giảm phụ thuộc chéo trong GameScene theo từng thay đổi nhỏ. Kiểm popup, map và save trước/sau ở ba viewport.
5. **Cổng nội dung và P3.** HW-Design/HW-Lore xử lý asset Fallen Knight, Marden/Satyr và câu chữ còn mở. Giữ MAIN MENU audio, 01B và CHAR-006 ở các cổng tương ứng. Chuẩn hóa ma trận bằng chứng mỗi đợt.

## Giới hạn của đợt rà soát

Mẫu runtime sử dụng input CDP và fixture tiến trình trong profile riêng. Ca boss giai đoạn hai/trao di vật gọi handler thật, chưa chơi trọn thao tác thắp đài và toàn tuyến SQ08. Thử nghiệm Portal thật, cloud thật, EVKey/UniKey vật lý, đánh giá nghe, GPU tích hợp/8 GB và toàn bộ đường đi tự nhiên vẫn chưa thực hiện. Bản báo cáo không triển khai các thay đổi đề xuất.
