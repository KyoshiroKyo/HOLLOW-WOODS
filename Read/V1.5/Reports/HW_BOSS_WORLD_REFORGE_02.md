# HW-BOSS-WORLD-REFORGE-02 · Kiểm kê và sửa hình ảnh

Baseline DEV04 là 47b5e36. Bản chạy localhost:3000 dùng nhánh riêng codex/boss-world-reforge-02.

| Boss | Content ID và runtime | Encounter |
| --- | --- | --- |
| Sir Mordric | HW-MON-BOSS-000002, boss_hooded_knight, HoodedKnightBoss | Deep Forest. Giới thiệu và kết trận dùng hooded_knight_encounter_intro và hooded_knight_encounter_defeat. 300 HP. Gắn với SQ08_PURIFY_FALLEN và quest_corrupted_crest. |
| Shadow Behemoth | HW-MON-BOSS-000003, boss_shadow_behemoth, ShadowBehemothBoss | Silent Mire. Sinh hoạt hoang dã theo lượt ghé, điểm xuất hiện DEV04, một mat_shadow_essence khi hạ. Không có boss quest hay encounter ID tách riêng trong code. |
| Mire Warden | HW-MON-BOSS-000001, mon_mire_warden, BossMireWarden | Broken Bell Shrine. BossEncounterSystem quản lý hoàn tất, khiên, phong ấn và relic_heart_of_roots. Nhánh thắng bằng HP hoặc ba nấc phong ấn. |

Phaser hiện dựng ba boss trên. Các lớp The Listener và The Echo có vòng đời riêng trong gameplay. Năm vùng Pending giữ cổng hiện có.

## Asset Identity Registry

| Thực thể | Nguồn và kết quả |
| --- | --- |
| Sir Vaelen | npc_campfire_knight, alias npc_campfire_knight_legacy và trợ chiến vaelen_encounter_ally là cùng nhân vật. Giữ cả hai sheet và portrait gốc. Class NPC chỉ cấp nhận diện Vaelen theo hai ID được khai báo. |
| Fallen Knight và hộ vệ Mordric | Texture fallen_knight_sheet khác key với Vaelen nhưng dùng cùng hình giáp từ 2D SL Knight v1.0, thấy được khi đối chiếu frame. NEED_ARTWORK. Chế độ guardPreview=1 dùng tạm frame Blind Huntress có sẵn trong Pixel_Art. Diện mạo production mặc định chờ Owner duyệt lựa chọn phù hợp. |
| FallenKnightApparition | Dùng sheet Fallen Knight gốc. Phần artwork riêng chờ cùng quyết định. |
| Dread Horseman | Sheet và portrait Dread Horseman riêng. Giữ nguyên. |
| Meliodas | Giữ nhận diện và atlas hiện có. |

## Nguyên nhân và sửa đổi

- Mordric trượt vì trạng thái walk chạy animation idle. Frame 4–7 còn mảnh kiếm trắng rời ở hàng 146–159 dưới chân. Tách clip chạy từ GIF gốc, chuẩn hóa điểm chân vào ô 160 px và loại mảnh trắng của frame idle. Vị trí vật lý và HP giữ nguyên. Nhát chém có cửa sổ va chạm theo phần vung kiếm. Defeat dùng chuỗi quỳ một lượt trước fade.
- Warden lật ảnh bất đối xứng quanh tâm cả ô 247 px trong khi thân lệch tâm. Đổi pivot hiển thị theo hướng, giữ collider, đồng bộ tốc độ frame đi và đuổi. Dấu sáng trên đầu và phần đuôi trắng có trong sprite nguồn của Warden.
- Behemoth có 12 px trong suốt dưới chân và thiếu bóng riêng. Neo sprite và bóng theo nền, bù offset body. Ba clip đập khớp báo trước, tiếp đất và phục hồi. Cú đập giữ mức sát thương cũ và chỉ trúng một lần mỗi đòn.
- Whispering Clearing là vùng nghi lễ. Nền tím nguyên gốc phủ kín cả hình chữ nhật. Chuyển nền qua mask hữu cơ để giữ lõi nghi lễ, lớp điều hướng và nền rừng. Tiled bổ sung đường, nền đá và cảnh quan hiện có quanh ba đấu trường.
- HUD Warden đặt tiến trình phong ấn dưới đồng hồ. HP boss và người chơi lấy cùng giá trị với thanh tỷ lệ. Mẫu chữ tiêu đề nhiệm vụ dùng font văn bản thường. Ảnh Owner nhắc tới chưa có trong tệp đính kèm nên danh tính biểu tượng lỗi cụ thể chưa xác minh.

Video Before và After lấy từ những lượt chơi trên localhost. Fixture dùng để đặt cờ, trang bị và vào khu vực. Các lượt sau dùng nút điều khiển thực tế để giao chiến. Lượt Warden đặt vị trí người chơi ở gần trụ để kiểm tra từng trụ.

## Xác minh chính xác frame 7

PreloadScene đăng ký assets/characters/bosses/hooded_knight_sheet.png với key hooded_knight_sheet và ô 160 × 160 px. Cả baseline và bản sửa đều có chuỗi hooded_knight_idle 0–7 ở 8 fps. Frame index 7 là ô thứ tám ở (1120, 0). 48 pixel trắng rời dưới chân được lấy ra khỏi asset, chân chuyển từ hàng 142 xuống 158. Runtime ghi nhận chân và tâm bóng cùng y = -192 tại điểm lấy mẫu, collider 48 × 46 px. Sheet sau sửa có kích thước 1920 × 960, gồm hàng thêm cho clip đi. Thư mục frame-7 chứa ảnh gốc đã cắt, ảnh so sánh, sheet, video và dữ liệu.

## Kết quả runtime

- Mordric mở và hoàn tất hội thoại, một lần trợ chiến Vaelen, nhận một huy hiệu. Continue và quay lại Deep Forest giữ cờ boss đã hạ. Trong bài thử hạ cả hai hộ vệ, boss giữ 300 HP, 0 sự kiện thắng và 0 huy hiệu.
- Behemoth hạ từ 160 xuống 0 HP, nhận một Tinh Chất Bóng Tối. Điểm spawn vẫn trong Silent Mire.
- Warden hạ từ 500 xuống 0 HP, nhận một di vật. Bài thử phá ba trụ dùng fixture vị trí trước khi đấu. Hai chiều Shrine và Silent Mire đi được bằng nút điều khiển khi đấu trường đã hoàn tất.
- Sáu lượt chuyển vùng qua collider và camera đạt. Crooked Path ghi nhận Fallen Knight canh gác ban ngày, sinh vật bóng tối xuất hiện DUSK/NIGHT và rút ở DAY. Outer Woods ghi nhận Sói Xương về đêm và kiểm tra ngoài vòng Sanctuary.
- TypeScript, build, verify:data 15/15, quest/ending A07 23/23, P2Game 23/23 và Save Schema 3 đạt. Ba bộ kiểm tra chuỗi source V15-42/46/47 giữ bảy assertion cũ thất bại trên baseline. V15-42 cũng có assertion pivot (0.336, 0.988) được thay bằng kiểm tra neo thực tế sau khi dùng pivot theo hướng.

## Binary Motion preview

Preview độc lập đọc alpha của từng frame Behemoth và tạo ký tự 0/1 trên một canvas. Có ba chế độ và tùy chọn giảm hiệu ứng. Kịch bản preview chạy các frame xuất hiện, tiếp cận, chuyển pha, đập và tan biến. Build gameplay dùng sprite thường.

| Chế độ khi đi | FPS đo trong bản quay | Thời gian vẽ trung bình | P95 thời gian vẽ | Heap cuối | Canvas |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 56.45 | 0.085 ms | 0.20 ms | 6.32 MB | 1 |
| Overlay | 59.95 | 0.183 ms | 0.50 ms | 8.07 MB | 1 |
| Silhouette | 59.95 | 0.157 ms | 0.30 ms | 8.38 MB | 1 |

Các phép đo cùng máy Chrome headless có quay video. Heap gồm code trang và phép đo. Cả ba bắt đầu khoảng 5.6 MB. Số liệu mô tả preview độc lập, chưa đo trong gameplay production.

## Lượt xác minh tiếp tục

Quét 60 frame thực sự được đăng ký cho Mordric. Idle 4–7 đều sạch mảnh trắng dưới chân. Giữ các pixel báo chiêu đã đối chiếu với bản powerup gốc của họa sĩ. Sửa thêm frame tấn công 35–38 để giữ đủ mũi kiếm và bỏ năm pixel rời của 36–38. Kích thước ô, chuỗi idle, tốc độ, collider và điều kiện kết trận giữ nguyên.

Lượt Mordric sau thay đổi ghi nhận kết trận một lần, nhận một huy hiệu, hoàn tất Continue và quay lại Deep Forest. Vaelen giữ nguyên sheet và portrait khi bật hoặc tắt preview hộ vệ. Cả hai hộ vệ dùng sheet preview riêng khi bật; mỗi hộ vệ giữ 100 HP. Bản mặc định chờ Owner duyệt artwork thay thế.

## Owner R2

- Atlas `meliodas_locomotion` cung cấp Idle, Walk và Run ở cả hai tư thế vũ khí. Registry ngừng đăng ký hai chuỗi chạy cũ. Thả một phím Shift trong khi vẫn giữ phím kia giữ đúng tốc độ chạy và clip. Thả phím thứ hai chuyển cả hai về đi bộ. Kịch bản phím thật xác nhận tốc độ 86 khi đi và 142 khi chạy.
- Hai hộ vệ Mordric dùng sheet và khóa clip riêng trong bản mặc định. Sheet lấy từ bản thử nhận diện R1 với asset sẵn có. Sir Vaelen dùng sheet và chân dung riêng. Hạ cả hai hộ vệ để lại boss ở 300 HP và chưa cấp huy hiệu. Trận Mordric hoàn chỉnh kết thúc với một huy hiệu, tiếp tục trò chơi và quay lại Rừng Sâu không hồi sinh boss.
- Deep Forest chuyển trang trí nằm sát mặt đất vào lớp `Ground Details` trong Tiled. Lớp này được vẽ vào nền tĩnh một lần. Đường đến vòng nghi lễ đổi từ sân đá rộng sang lối đá mòn liền mạch, giữ các cột và dấu nghi lễ. Lượt đo tương đương ghi nhận 856 → 835 đối tượng đăng ký culling. Đã đi qua ranh giới Deep Forest và Whispering Clearing bằng phím di chuyển.
- Build, dữ liệu 15/15, quest và ending 23/23, P2Game 23/23 và Save Schema 3 đạt. Kiểm tra bản Windows qua launcher cục bộ gồm New Game, di chuyển, tài nguyên hộ vệ, checksum sheet Mordric và Binary Motion preview. Lượt này chơi lại Mordric theo phạm vi phản hồi Owner.

## Owner R3

Ảnh Owner khớp nhất với `armed_idle_left_1` của atlas `meliodas_locomotion`. Trên R2, bản ghi từng khung hình bắt được tám lần dùng Idle khi thân nhân vật vẫn dịch chuyển trong kịch bản thử. Chuyển Walk/Run cũng đi trước bước vật lý khi đổi Shift. Arcade Physics dùng lệnh vận tốc từ lượt trước, trong khi player đã chuyển clip theo lệnh kế tiếp.

R3 ghi nhận gait và hướng lúc Arcade hoàn thành bước, rồi chọn clip theo chuyển động đã áp dụng lên sprite. Kiểm tra WASD, phím mũi tên, rút và cất kiếm, đổi tay Shift, góc vật cản và đường từ Deep Forest đến Whispering Clearing. Tại 773 khung hình kiểm tra không ghi nhận Idle khi đang dịch chuyển, Run khi đi bộ hoặc sai nhịp lúc đổi Shift. Sheet sprite giữ nguyên theo ảnh đối chiếu.

## Owner R4

- The Listener săn đuổi và gây 25 HP khi chạm vào ban đêm. Ban ngày và hoàng hôn, gặp trực diện trong tầm nhìn làm mất 18 Tinh Thần. Nếu chạm sát trước khi bị phát hiện, nó có thể đánh một lần gây 8 HP và 22 Tinh Thần. Cả hai hành vi đều dẫn đến rút lui và tắt va chạm. Kiểm tra ban ngày, hoàng hôn, ban đêm và vùng Sanctuary.
- Fallen Knight thường ở lối vào Rừng Sâu còn dùng tạo hình giáp giống Vaelen trong R3. Bản này dùng lại sheet hộ vệ hiện có cho Fallen Knight thường, hai hộ vệ và ảo ảnh. Hoạt ảnh của hộ vệ và lính thường giữ các khóa riêng. Vaelen tiếp tục dùng sprite và chân dung riêng.
- Mordric có 1.000 HP. Nhát chém gây 36 HP, tăng từ 26. Tụ chiêu và vung kiếm lần lượt 780 và 640 ms. Hồi giữa các đòn 1.250 ms ban ngày và 950 ms ban đêm. Đo trong game ban ngày lần lượt 784, 651 và 1.251 ms. Kiểm tra đỡ đòn không mất HP và Vòng Sáng ngắt tụ chiêu.
- Lượt trợ chiến ở 150 HP mở thoại Sir Vaelen. Sau thoại, Vaelen lao vào, tạo cơ hội 2,8 giây để gây gấp đôi sát thương lên Mordric. Trận đấu thật đi hết từ 1.000 đến 0 HP, cấp một huy hiệu, qua được Continue và không tái sinh boss khi quay lại. Lượt hạ riêng cả hai hộ vệ giữ nguyên 1.000 HP của Mordric, không hoàn thành trận và không cấp huy hiệu.

## Owner R5

- R4 tạo lại Fallen Knight và Dread Horseman ngay khi cá thể cuối cùng biến mất khỏi danh sách đang chạy. R5 ghi lần bị hạ theo phân khu, loại quái và tọa độ sinh cảnh gốc. Các cờ đi theo Save Schema 3. Quái còn sống tiếp tục xuất hiện đúng sinh cảnh và giờ. Save cũ không có dữ liệu về lần hạ quái thường trước R5.
- Fallen Knight dùng bộ hiệp sĩ của Maxime Nourry. Chuỗi chết trích từ `knight_death2_sheet.png` và giữ tám frame chết, tan rã. Ảo ảnh tiếp tục thể hiện cùng nhân vật Fallen Knight. Hộ vệ dùng bộ Knight Hero của Jahnu. Hai nguồn lấy từ `HOLLOW_WOODS_EXPORT/Pixel_Art/Characters/Knights`. Runtime mỗi loại dùng sheet 512 × 384 với ô 64 × 64. Dread Horseman dùng bộ PixelHorse V1.0 đã tích hợp. Vaelen và Mordric dùng sheet riêng.
- Kiểm tra hồi sinh trong cùng vùng, khi quay lại vùng, qua chu kỳ ngày đêm và tải Continue. Fallen Knight, Dread Horseman, Sói Xương, Quạ Bóng Tối, Bóng Mắt, hai hộ vệ và Shadow Behemoth đều giữ trạng thái đã hạ theo lượt thử. Hạ cả hai hộ vệ vẫn để Mordric đạt 1.000 HP. Shadow Behemoth cấp một Tinh Chất Bóng Tối và không trở lại ở Silent Mire.

## Owner R6

- Ảnh Owner khớp nhất với `armed_idle_left_2` trong atlas `meliodas_locomotion`. Trong bài tái hiện R5, khi tháo vật cản trong lúc giữ A, tọa độ X vẫn đứng tại 335. Đi chéo dọc tường theo chiều dọc phát clip đi sang trái.
- R6 tiếp tục gửi vận tốc cho Arcade để giải phóng hướng khi vật cản thôi chặn. Khi trượt chéo, giữ một thành phần vận tốc nhỏ hướng vào vật cản để kiểm tra tiếp xúc và chuẩn hóa toàn bộ vector. Chuyển động thực tế quyết định clip đứng, đi, chạy và hướng hiển thị. Trượt góc cập nhật thân vật lý một lần rồi Arcade chuyển độ dịch sang sprite.
- Đã kiểm tra nút giữ qua vật cản thay đổi, hướng trượt, nhả phím, đổi tay Shift, rút/cất kiếm, tải Continue và đường đi từ Rừng Sâu sang Khoảng Trống Thì Thầm. Kịch bản Continue đo 86 px/giây khi đi bộ và 142 px/giây khi chạy.

## Owner R7

- Tái hiện tại Mẩu Nhật Ký Cũ Bị Rách. R6 xóa phím đang giữ khi đóng trang giấy và xóa lần nữa sau tween 120 ms. R7 trả điều khiển khi đóng, khôi phục các phím hướng và Shift đang giữ, và chặn hành động bên dưới trang giấy khi đang đọc. Lượt chạy xác minh Escape, cất bằng E, giữ phím qua lúc đóng, đổi đi/chạy và nhả phím ngay trong modal.
- R6 hủy và tạo lại quái khi bước qua ranh giới giữa Silent Mire và Ancient Rune Puzzle. R7 chia sẻ vòng đời của Behemoth và quái đêm trên hai phân khu này. Lượt đi bằng phím hai chiều giữ đúng đối tượng và 138 HP của Behemoth, đồng thời Sói Xương còn hiện diện.
- Hai lính gác áo bạc 70 HP ở Rừng Sâu dùng atlas Loreon. Cả hai phải bị hạ trước khi Mordric và hai hộ vệ xuất hiện. Đã kiểm tra mốc 0, 1 và 2 lính bị hạ. Giữ tuyến Ba Cột Đá và Phong Ấn Rễ Cổ tới Miếu Chuông. Asset từ [Loreon Knight của sanctumpixel](https://sanctumpixel.itch.io/loreon-knight-character). Đã kiểm kê `Assets.zip`, chưa xác minh được nguồn và giấy phép để đưa gói này vào bản bàn giao.
- The Listener dùng tiếng thì thầm sẵn có và hiệu ứng tan trong 520 ms khi rút lui. Ban ngày gặp trực diện trừ 24 Tinh Thần, chạm sát trừ 28 Tinh Thần và 8 HP. Va chạm tắt khi bắt đầu tan, còn truy đuổi ban đêm giữ nguyên hành vi. Kịch bản thử xác nhận tan và trở lại ở đêm.

## Owner R8

- Ảnh Owner khớp với frame `armed_idle_left_4` trong atlas runtime `meliodas_locomotion`. Lượt chơi trước sửa phát cả sáu frame đứng cầm kiếm hướng trái từ sheet K1. Đây là chuỗi xuất hiện sau khi nhả phím khi đang nhìn trái.
- Thay sáu ô 64 × 64 bằng bản lật ngang của sáu frame đứng cầm kiếm hướng phải từ sheet K2 trong cùng atlas. Giữ frame key, timing, điểm đặt chân, bóng, clip đi và clip chạy. Kiểm tra RGBA xác nhận 138 ô còn lại giữ nguyên.
- Lượt chơi bằng phím ở Ngã Tư Sương Mù kiểm tra đi phải, đi trái, giữ Shift để chạy trái, nhả Shift để đi và dừng. Trình duyệt phát đủ sáu frame đứng mới theo đúng atlas. Không ghi nhận frame đứng trong các chặng đang di chuyển.

## Owner R9

- Ở Rừng Sâu, hạ đủ hai Hiệp sĩ Trắng sẽ gọi hai Kỵ Binh và hai Hiệp sĩ Đỏ. Hạ hết bốn viện binh mới mở trận Mordric. Kết quả từng cá thể đi theo cờ sinh cảnh của Save Schema 3. Save đã tới Mordric qua lựa chọn hội thoại hoặc đã hạ hộ vệ được giữ quyền vào trận.
- HP và sát thương mỗi đòn (Trắng 95/19, Đỏ 100/22, Kỵ Binh 110/24, hộ vệ 115/19). Giáp giảm 15% sát thương thường, đòn nhẹ không ngắt thế công đã báo trước. Đỡ đúng nhịp mở phản công và đánh vào khoảng hồi sức gây gấp đôi sát thương. Các hiệp sĩ áp sát hai bên và luân phiên ra đòn. Kỵ Binh báo đòn 620 ms rồi lao cố định theo hàng ngang. Mordric giữ 1.000 HP và mốc gọi Vaelen 150 HP.
- Hiệp sĩ Đỏ dùng sheet riêng đóng từ [Heavy Knight của Jahnu](https://jahnu.itch.io/heavy-knight-64-64), phối giáp đỏ từ các pose gốc đã có. `Assets.zip` được kiểm tra nhưng chưa có giấy phép xác minh. Hiệp sĩ Trắng dùng Loreon Knight, Kỵ Binh dùng PixelHorse V1.0 và hộ vệ vẫn dùng sheet riêng của đợt trước.
- Lượt kiểm thử xác nhận đúng số lính qua từng đợt, một đòn Kỵ Binh trừ 24 HP, né ngang giữ nguyên HP, Continue và rời vùng giữ trạng thái lính đã gục. Kịch bản dùng phím thật để kiểm tra giao tranh và dùng fixture hạ lính tại các mốc cần đối chiếu điều kiện mở đợt.
- Lượt đánh Mordric từ tình huống save cũ đến đoạn kết xác nhận quyền vào trận, Vaelen trợ chiến một lần, một Huy Hiệu Hiệp Sĩ Tha Hóa và Continue sau khi thắng. Launcher Windows R9 cũng đã mở Continue từ save giữa đợt viện binh và tải đủ atlas.
- R9.1 bổ sung kiểm tra Hiệp sĩ Đỏ né sang bên và đỡ đòn bằng V. Đòn nhẹ làm địch mất 21 HP sau giáp, thông báo hiển thị đúng 21 HP. Lượt đỡ giữ nguyên máu người chơi và mở pha sơ hở.

## Owner R10

- Tái hiện tại Đường Mòn Quanh Co. Trên baseline R9.1, va chạm ban ngày chạy trước kiểm tra tầm nhìn và trừ 8 Sinh Lực ở lần gặp đầu. Hai đường phát hiện nay dùng chung thứ tự gặp theo ngày trong Save Schema 3.
- Lần đầu chỉ trừ 30% Tinh Thần tối đa rồi ẩn trong sương. Sau khi người chơi rời vị trí và Kẻ Lắng Nghe xuất hiện lại, lần gặp thứ hai báo trước 190 ms rồi lao một lần theo hướng đã khóa. Nếu trúng thì trừ 15% Sinh Lực tối đa. Trúng hoặc né được đều kết thúc bằng tan vào sương và tắt va chạm đến khi trời tối.
- Lượt thử xác nhận va chạm trực tiếp ở lần đầu, hai lần Continue, cú lao trúng, lăn né không mất HP, mở lại săn đêm và lần hù đầu của ngày mới. Kiểm tra tỷ lệ trên 140 Tinh Thần tối đa và 160 Sinh Lực tối đa. Giữ tuyến truy đuổi theo kịch bản Hồi 5 và Save Schema 3.

## Owner R11

- Tăng chiều rộng Rừng Sâu từ 1.280 lên 1.600 px, thêm nhánh đường tới sân Mordric. Trạm Hiệp sĩ Trắng và lối viện binh có vùng kích hoạt và điểm xuất hiện riêng trong lớp Tiled Mordric Encounter. Các điểm đã hạ tiếp tục dùng khóa Save Schema 3 từ các bản trước.
- Vaelen dẫn đường tới phế tích. Lời thoại trạm gác, viện binh, Bia Lời Thề và Mordric nối dấu trên bao kiếm, ván cờ dang dở và lời thề Bellhollow với lượt trợ chiến và việc trao huy hiệu. SQ08 cập nhật bước đến sân và thắng boss, dành bước cuối cho Vaelen.
- Hai phiến áp lực và lỗi chạm ấn sai đều báo vòng nguy hiểm trước khi kích hoạt. Ba ấn phải được đánh thức theo Bia Lời Thề sau khi vượt qua viện binh. Cửa mở qua Continue. Save đã tới Mordric được tiếp tục ở sân mới.
- Kiểm tra runtime bằng phím thật cho kích hoạt bước đầu, đọc bia, nhập sai/đúng, né bẫy, đi qua cửa và Continue. Dùng fixture hạ lính ở mốc đối chiếu sinh đợt. Lượt hồi quy riêng đánh Mordric từ 1.000 xuống 0 HP bằng điều khiển, xác nhận Vaelen trợ chiến một lần, kết thoại và một huy hiệu.

## Owner R12

- Đối chiếu video R11 cho thấy cây che phía nam sân, chân boss, hộ vệ và Vaelen dồn gần cửa. Vùng giao tranh trong Tiled tăng từ 244 × 222 lên 376 × 327 px. Dời Mordric vào sâu hơn, đưa cây và đá lớn về rìa. Kiểm tra chạy qua các lối phía bắc, nam và đông trong runtime. Vaelen vào từ sườn trống để hiện rõ bên cạnh Mordric.
- Lượt xác minh trước sửa ghi nhận Vòng Sáng bật sẵn làm Mordric tụ chiêu rồi choáng mà không vung kiếm. Nay bật [F] trong lúc tụ chiêu mới ngắt được bằng ánh sáng. Đòn đã báo giữ nguyên hướng và chỉ gây sát thương trong cung đánh thấy trên nền, lực đẩy đi qua Arcade Physics. Giữ mức HP và sát thương của Mordric.
- Save đã nghe hết lời thoại mở đầu tiếp tục vào trận luôn, kể cả save R11 chỉ có lựa chọn thoại. Lượt thử kiểm tra mở đầu lần đầu, Continue, bẫy, trình tự ba ấn và cửa, đánh trọn Mordric với Vaelen, và đúng một huy hiệu.

## Owner R13

- Lấp 26 ô trống trong lớp lát đá của sân Mordric bằng cùng loại gạch Tiled đang dùng. Mặt nền ngoài sân, điểm xuất hiện và lớp va chạm giữ nguyên.
- Bản trước phát hoạt ảnh đứng suốt lượt trợ chiến và mở sơ hở ngay khi bắt đầu đối thoại. Sir Vaelen xuất hiện ở cuối trận khi Mordric còn 150 HP, kể cả khi một đòn đủ hạ boss. Vaelen lao vào, gạt kiếm theo frame 11 của sheet runtime (chỉ số từ 0) rồi mở cửa sổ phản công 2,8 giây với sát thương gấp đôi. Vaelen không trực tiếp trừ HP của Mordric. Hai hoạt ảnh Run và Attacks trích từ asset 2D SL Knight v1.0 đã có.
- Hộ vệ tăng từ 115 lên 145 HP và từ 19 lên 23 sát thương. Hộ vệ áp sát nhanh hơn và luân phiên ra đòn với Mordric. Sau khi bị phá tụ chiêu thường, Mordric báo thế ghì kiếm bằng cung màu vàng. Đòn nhẹ vẫn gây sát thương. Vòng Sáng, trọng kích, kỹ năng vũ khí và phản đòn có thể phá thế ghì kiếm.
- Lượt thử có kiểm soát xác minh hoạt ảnh trợ chiến, mốc 150 HP, nhân đôi sát thương, dọn Vaelen khi hết lượt và phá thế ghì kiếm bằng [F]. Lượt chơi bằng chuột và phím thắng Mordric từ 1.000 HP, nhận một huy hiệu, hoàn thành bước đánh boss của SQ08, đi được ba lối sân, Save/Continue và quay lại Rừng Sâu.

## Owner R14

- Hai hộ vệ mở trận, Hiệp sĩ Đỏ vào ở 350 HP và Kỵ Binh Hắc Ám vào ở 200 HP đều có 300 HP. Hai viện binh vào từ các điểm đánh dấu riêng trong Tiled, giữ khoảng cách lúc vào sân và luân phiên ra đòn với Mordric. Lính ở các đợt trên đường vào sân giữ chỉ số cũ.
- Vaelen trợ chiến khi Mordric còn 500 HP. Cú gạt kiếm mở cửa sổ 2,8 giây gây gấp đôi sát thương. Đòn vượt mốc dừng ở 500, 350 hoặc 200 HP cho tới khi lượt tương ứng kích hoạt.
- Save Schema 3 giữ các hộ vệ đã bị hạ và phần thưởng theo cờ hiện có. Nếu Continue giữa trận, Mordric bắt đầu lại với 1.000 HP, còn hộ vệ từng bị đánh bại không trở lại. Hộ vệ và viện binh giữ điều kiện bị hạ độc lập với boss.

## Owner R15

- Khi Mordric còn 500 HP, Hiệp sĩ Đỏ và Kỵ Binh Hắc Ám cùng vào sân với 300 HP mỗi người. Cờ hạ từng hộ vệ của Save Schema 3 giữ nguyên.
- Vaelen chạy tới hộ vệ, gây sát thương ở frame chạm kiếm và đổi mục tiêu khi đối thủ gục. Mordric vẫn chiến đấu bình thường và chỉ nhận sát thương từ Meliodas.
- Sau đòn kết thúc, Mordric hạ kiếm và trao lời nhắn về Bellhollow. Vaelen quỳ bên cạnh và đáp lại chuyện ván cờ dang dở. Huy Hiệu Hiệp Sĩ Tha Hóa vẫn trao một lần, với bước nhiệm vụ trả huy hiệu cho Vaelen giữ nguyên.

## Owner R16

- Dùng đúng hiệp sĩ giáp đen và áo choàng đỏ từ ba sheet Knight Idle, Walk và Attack, trong Assets.zip do Owner cung cấp. Đóng 19 frame gốc vào sheet 640 × 240, đảo hướng ngang cho đúng quy ước AI và bảo toàn màu. Nguồn artwork [Fantasy Pixel Art Asset Pack của teamgriffin](https://teamgriffin.itch.io/molly-asset-pack). Bộ gốc có hoạt ảnh đứng, di chuyển và đánh. Khi trúng đòn hoặc gục, nhân vật dùng tư thế của chính bộ này với hiệu ứng phản hồi và tan dần sẵn có.
- Sát thương từ 22 lên 34 HP, Tinh Thần từ 11 lên 16. Tốc độ áp sát từ 90 lên 130 px/giây. Mỗi đòn chém giơ kiếm trong 265 ms, chỉnh hướng trong 100 ms đầu rồi khóa hướng. Chỉ hai frame quét kiếm gây sát thương. Đòn có bước lao ngắn và AI né sang sườn thoáng khi phía ưu tiên bị chặn.
- Hiệp sĩ Đỏ trên đường vào sân và ở hai điểm tuần tra mới có 160 HP. Hiệp sĩ Đỏ tiếp viện ở mốc Mordric còn 500 HP có 300 HP. Hai tuần tra chỉ xuất hiện sau khi Mordric thất bại, ở lối vào Đầm Lầy Tĩnh Lặng và rìa ngoài Miếu Chuông Phế Tích. Đã xác nhận bằng runtime rằng việc hạ một tuần tra lưu riêng theo khu vực, không tái sinh khi quay lại.

## Owner R17

- Trong R16, kỵ binh Mordric có thể giương vó trước tường rồi lao khoảng 15 px và vào hồi sức. Khi mục tiêu lệch trục ngang, nó phải chạy chỉnh hàng trước khi lao. Kỵ binh tuần tra cũ cũng dùng đường lao ngang.
- Kỵ binh quét thân ngựa qua vật cản trước khi bắt đầu đòn. Nó tìm một khoảng trống bên sườn khi đường hiện tại bị chắn. Đòn có thể đi chéo. Vệt cảnh báo hiển thị hướng lao, chỉnh trong 160 ms đầu giương vó rồi giữ hướng. Va chạm và lực đẩy tính theo hướng thực tế. Kỵ binh vào hồi sức khi hết đà hoặc chạm vật cản.
- Kịch bản cùng vị trí xác minh tìm lại đường sau vật cản, lao chéo, né ngang bằng phím và một cú lao trúng trừ 24 HP ở sân Mordric. Kỵ binh tuần tra Đường Mòn Quanh Co đã lao chéo và trừ đúng 18 HP. Lượt đánh trọn Mordric xác nhận cảnh từ biệt, một huy hiệu, Continue và quay lại Rừng Sâu.

## Owner R18

- Kết thúc cuộc nói chuyện từ biệt sẽ chuyển boss Mordric thành NPC tại vị trí cuối trận. Vaelen rời cảnh sau đó. Continue từ save đã thắng sẽ đặt NPC ở điểm Mordric trong sân Rừng Sâu. Cả hai đường dẫn dùng chung cờ thắng trận và cùng hình dung Mordric đã hạ kiếm.
- Nhấn E để nghe lời dẫn về ký ức. Save Schema 3 lưu việc đã nghe qua cờ mordric_memory_intro_heard. Nội dung nhiệm vụ chi tiết chờ Owner thiết kế. Lời dẫn chưa mở mục tiêu, phát thưởng hay nâng cấp mốc thức tỉnh.

## Owner R19

- Mordric từ từ hạ kiếm trong cảnh từ biệt, giữ tay trên chuôi và chống mũi kiếm xuống ngang mặt nền với chân. NPC ở cùng tư thế khi đối thoại, quay mặt và tải Continue. Tái sử dụng thân, tay và lưỡi kiếm của sheet hiện có.
- Bốn ô mới nằm ở 43, 44, 70 và 71. Khung 71 là dáng đứng sau trận. Đối chiếu RGBA xác nhận tất cả 68 ô còn lại giữ nguyên, gồm cả các frame chiến đấu và frame 7 đã kiểm toán.

## Owner R20

- Chỉnh dáng sau trận của Mordric sang tư thế tuyên thệ. Hai tay đặt chồng trên chuôi trước ngực. Chuôi, lưỡi và mũi kiếm cùng trục giữa tại x = 80 trong ô 160 px. Mũi kiếm chạm hàng 158, ngang mặt nền với chân.
- Chỉ thay RGBA trong bốn ô từ biệt 43, 44, 70 và 71. Một tư thế được dùng khi kết thúc từ biệt, khi trò chuyện với NPC và khi Continue.
