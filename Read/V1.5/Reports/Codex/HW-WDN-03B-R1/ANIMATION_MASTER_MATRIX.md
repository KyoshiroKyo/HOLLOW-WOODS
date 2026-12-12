# Animation Master Matrix · WDN-03B-R1

**V3.2 Original · Tỷ lệ phát triển 0,80×**

Mỗi ô ghi số frame và FPS sprite. Turn R1 đã kiểm tra kỹ thuật. Owner duyệt chuyển động ở bước nghiệm thu.

## Bộ chiến

| Action | North | South | West | East |
|---|---:|---:|---:|---:|
| idle | 12 @ 12 | 12 @ 12 | 12 @ 12 | 12 @ 12 |
| walk | 12 @ 14 | 12 @ 14 | 12 @ 14 | 12 @ 14 |
| run | 14 @ 18 | 14 @ 18 | 14 @ 18 | 14 @ 18 |
| guard | 12 @ 12 | 12 @ 12 | 12 @ 12 | 12 @ 12 |
| dodge | 16 @ 18 | 16 @ 18 | 16 @ 18 | 16 @ 18 |
| swordAttack | 16 @ 18 | 16 @ 18 | 16 @ 18 | 16 @ 18 |
| swordAttackII | 18 @ 18 | 18 @ 18 | 18 @ 18 | 18 @ 18 |
| swordAttackIII | 20 @ 20 | 20 @ 20 | 20 @ 20 | 20 @ 20 |
| hurt | 10 @ 16 | 10 @ 16 | 10 @ 16 | 10 @ 16 |
| stagger | 14 @ 16 | 14 @ 16 | 14 @ 16 | 14 @ 16 |
| defeat | 20 @ 16 | 20 @ 16 | 20 @ 16 | 20 @ 16 |
| kneeling | 16 @ 16 | 16 @ 16 | 16 @ 16 | 16 @ 16 |
| soulRecognition | 16 @ 16 | 16 @ 16 | 16 @ 16 | 16 @ 16 |
| swordManifest | 14 @ 16 | 14 @ 16 | 14 @ 16 | 14 @ 16 |
| soulDormant | 12 @ 12 | 12 @ 12 | 12 @ 12 | 12 @ 12 |
| soulMovement | 12 @ 16 | 12 @ 16 | 12 @ 16 | 12 @ 16 |
| soulAwakening | 18 @ 18 | 18 @ 18 | 18 @ 18 | 18 @ 18 |
| soulFading | 16 @ 16 | 16 @ 16 | 16 @ 16 | 16 @ 16 |
| Turn hướng liền kề | 2 × 13 @ 20 | 2 × 13 @ 20 | 2 × 13 @ 20 | 2 × 13 @ 20 |

## Cưỡi ngựa

| Action | North | South | West | East |
|---|---:|---:|---:|---:|
| idle | 12 @ 12 | 12 @ 12 | 12 @ 12 | 12 @ 12 |
| walk | 12 @ 14 | 12 @ 14 | 12 @ 14 | 12 @ 14 |
| trot | 12 @ 16 | 12 @ 16 | 12 @ 16 | 12 @ 16 |
| gallop | 14 @ 18 | 14 @ 18 | 14 @ 18 | 14 @ 18 |
| rear | 16 @ 16 | 16 @ 16 | 16 @ 16 | 16 @ 16 |
| stop | 15 @ 18 | 15 @ 18 | 15 @ 18 | 15 @ 18 |
| spearAttack | 16 @ 18 | 16 @ 18 | 16 @ 18 | 16 @ 18 |
| spearAttackII | 18 @ 18 | 18 @ 18 | 18 @ 18 | 18 @ 18 |
| hurt | 10 @ 16 | 10 @ 16 | 10 @ 16 | 10 @ 16 |
| stagger | 14 @ 16 | 14 @ 16 | 14 @ 16 | 14 @ 16 |
| dismount | 30 @ 20 | 30 @ 20 | 30 @ 20 | 30 @ 20 |
| spearDissolve | 16 @ 16 | 16 @ 16 | 16 @ 16 | 16 @ 16 |
| Turn hướng liền kề | 2 × 13 @ 20 | 2 × 13 @ 20 | 2 × 13 @ 20 | 2 × 13 @ 20 |

## Chiến Mã U Linh

| Action | North | South | West | East |
|---|---:|---:|---:|---:|
| idle | 12 @ 12 | 12 @ 12 | 12 @ 12 | 12 @ 12 |
| walk | 12 @ 14 | 12 @ 14 | 12 @ 14 | 12 @ 14 |
| trot | 12 @ 16 | 12 @ 16 | 12 @ 16 | 12 @ 16 |
| gallop | 14 @ 18 | 14 @ 18 | 14 @ 18 | 14 @ 18 |
| rear | 16 @ 16 | 16 @ 16 | 16 @ 16 | 16 @ 16 |
| stop | 15 @ 18 | 15 @ 18 | 15 @ 18 | 15 @ 18 |
| mistAppearance | 18 @ 16 | 18 @ 16 | 18 @ 16 | 18 @ 16 |
| mistDisappear | 18 @ 16 | 18 @ 16 | 18 @ 16 | 18 @ 16 |
| Turn hướng liền kề | 2 × 13 @ 20 | 2 × 13 @ 20 | 2 × 13 @ 20 | 2 × 13 @ 20 |

## 24 clip Turn R1

Mỗi mã dưới đây đã dựng 13 frame, được đối chiếu atlas và chờ Owner duyệt chuyển động.

| Form | Bắc | Nam | Tây | Đông |
|---|---|---|---|---|
| Dismounted | North→West, North→East | South→East, South→West | West→South, West→North | East→North, East→South |
| Mounted | North→West, North→East | South→East, South→West | West→South, West→North | East→North, East→South |
| Spectral Warhorse | North→West, North→East | South→East, South→West | West→South, West→North | East→North, East→South |

Các clip ngoài Turn kế thừa trạng thái kỹ thuật WDN-03B. Pose chéo chỉ dùng trong xoay hướng của sandbox.
