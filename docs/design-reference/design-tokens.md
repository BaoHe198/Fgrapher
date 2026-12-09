# Hệ thống màu sắc và kiểu chữ của Fgrapher

Các giá trị này được trích từ `Fgrapher Web UI Kit.html`. File gốc chỉ có một màn
hình landing page; vì vậy token là định hướng chung, không phải bằng chứng rằng mọi
màn hình dashboard/auth đã được thiết kế sẵn.

Muốn xác minh giá trị chính xác, mở
`docs/design-reference/Fgrapher Web UI Kit.html` trong trình duyệt. Token đã được
đưa vào `src/app/globals.css` và font được cấu hình trong `src/app/layout.tsx`.

> **Cập nhật 17/11/2026 (quyết định của chủ dự án): bảng màu, nút và phông
> chữ chuyển sang phong cách Sentry; bố cục các trang tham khảo Airbnb.**
> Tên biến giữ nguyên để không phải đổi hàng trăm class trong code, nhưng giá
> trị đã đổi:
>
> - `--green-*` giờ là thang **tím than** (mực), `--green-900` = `#1F1633`.
> - `--gold-*` giờ là thang **tím nhấn**, `--gold-400` = `#6A5FC1`
>   (`hsl(247 44% 56%)`, màu nút "Sign in" của Sentry), chữ trên nền nhấn
>   màu trắng. Hình mặt trời giờ vàng dùng màu hổ phách (`amber-*`).
> - `--neutral-*` chuyển từ xám ấm sang xám ngả tím (hue 260).
> - Giao diện tối giống Sentry: nền `hsl(264 40% 12%)`, nút chính màu trắng
>   chữ tím than, màu "thành công" là xanh chanh `hsl(77 83% 62%)`.
> - Phông chữ thường: **Lexend** (Rubik của Sentry không có dấu tiếng Việt).
>   Phông tiêu đề: Bricolage Grotesque, đậm 700.
> - Nút: chữ in hoa, giãn chữ 0,04em, bo góc 8 px; nút viền dày 2 px, viền
>   tím nhạt ở giao diện tối.
>
> Bảng màu ở mục 2 bên dưới là bản cũ (xanh rừng và vàng), giữ lại để tra
> lịch sử. Giá trị đang dùng nằm trong `src/app/globals.css`.
>
> Tông tím này đã được thay bằng Xanh rêu + kem từ 09/12/2026 (khối dưới).

> **Chốt và áp vào code 09/12/2026 (quyết định của chủ dự án):** bảng
> màu tiếp theo là **Xanh rêu + kem**, làm theo cách Starbucks dùng màu
> (theo bản mô tả design system của bên thứ ba, VoltAgent
> `awesome-design-md/starbucks`), nhưng lệch màu để không giống Starbucks.
> Bản vẽ tham chiếu (quy tắc, trang chủ, hồ sơ, 4 màn điện thoại sáng/tối)
> nằm ở trang "Xanh rêu + kem" của canvas
> https://claude.ai/artifact/29FJTvTrNVdkTUShYm58es#page-xanh-kem.
> Trong `globals.css` tên biến vẫn giữ: `--green-*` là thang **rêu sẫm**
> (mực, `--green-900` = `#1F3D34`), `--gold-*` là thang **rêu nút**
> (`--gold-400` = `#2D6A50`). Hổ phách có token riêng `--brand-highlight`
> (lớp `text-brand-highlight`, `fill-brand-highlight`) và
> `--brand-highlight-text`, để không ai lấy nó làm chữ thường hay ô "hôm
> nay" của lịch. `--brand-accent` là rêu `#2D6A50` (tối `#A9D3BC`) vì lịch
> dùng nó làm màu chữ. Màu "thành công" là xanh lá tươi `#15703A` để khác
> màu rêu của nút. Nút (`components/ui/button.tsx`) bỏ chữ in hoa.
>
> | Vai trò        | Sáng      | Tối       | Dùng cho                                   |
> | -------------- | --------- | --------- | ------------------------------------------ |
> | Nền trang      | `#F4F1EA` | `#1F3D34` | Nền kem, không dùng trắng tinh             |
> | Thẻ, hộp thoại | `#FFFFFF` | `#2A4C41` |                                            |
> | Kem đậm        | `#ECE7DC` | —         | Dải ngăn mục, nhãn thường                  |
> | Rêu tiêu đề    | `#1E4D3D` | `#B8E0CA` | Tiêu đề, tên mục, giá                      |
> | Rêu nút        | `#2D6A50` | `#E8DFC9` | Nút chính (chữ trắng; tối: chữ `#1F3D34`)  |
> | Rêu sẫm        | `#1F3D34` | `#142D24` | Dải nền sẫm, chân trang, nút Đăng ký, logo |
> | Rêu nhạt       | `#DCE8E0` | —         | Nhãn "Đã xác minh", mục đang chọn          |
> | Hổ phách       | `#B97D33` | `#E8B977` | CHỈ cho "Nổi bật" và sao đánh giá          |
> | Chữ hổ phách   | `#8A5A12` | `#EDC58A` | Chữ của nhãn "Nổi bật"                     |
> | Chữ chính      | `#222220` | `#F3F1EA` | Không dùng đen tuyền                       |
> | Chữ phụ        | `#5F5C55` | `#C9D4CD` | Ngày, địa điểm, chú thích                  |
> | Viền ô nhập    | `#8F8B82` | `#9BB5A8` | Đủ 3:1 so với nền thẻ                      |
> | Đường kẻ       | `#D6D3CB` | `#406357` | Chỉ trang trí, không phải viền ô nhập      |
>
> Quy tắc: mỗi sắc xanh một vai trò; mọi nút bo tròn hai đầu (50 px), cao
> tối thiểu 44 px, bấm thì co 95%; bóng thẻ hai lớp nhẹ
> (`0 0 0.5px rgba(0,0,0,.14), 0 1px 1px rgba(0,0,0,.18)`); phần quan trọng
> là dải rêu sẫm hết chiều ngang, chữ trắng, chữ phụ trắng 70%; không
> gradient; thứ bậc chữ bằng độ đậm và màu. Giữ logo khung ảnh và phông
> Lexend. Mọi cặp chữ/nền trong bảng đã tính đạt 4,5:1 trở lên.
>
> **Giao diện tối là nền rêu, không phải đen** (chủ dự án, 09/12/2026). Các
> lớp đều là rêu, sáng dần khi nổi lên: lõm `#182F27` < trang `#1F3D34` <
> thanh trên cùng, menu `#24453A` < thẻ `#2A4C41` < lớp nổi `#33594C`. Dải
> sẫm (chân trang kêu gọi, dải "Đặt lịch yên tâm", bảng giá) thấp hơn trang
> một bậc, `#142D24`. Vì trang đã là rêu, ở giao diện tối các bậc
> `--green-800/900/950` và `--gold-400/500` được đặt lại trong `.dark`:
> nút tìm kiếm, ghim, chấm bản đồ dùng rêu sáng hơn `#378060` (chữ trắng
> 4,75:1, tách khỏi nền 2,5:1). Màu "thành công" giữ xanh chanh, nền hộp
> `#3A5418`, để không lẫn với nền rêu. Mọi màu chữ đạt 4,5:1 trên lớp sáng
> nhất (lớp nổi). Riêng khu "Phòng tối" ở trang chủ cố ý giữ đen với ánh đèn
> đỏ, giống nhau ở cả hai giao diện.

## 1. Nhận diện thương hiệu

- Xanh rừng đậm làm màu chính.
- Vàng ấm làm màu nhấn.
- Nền kem/trắng ấm thay cho trắng lạnh.
- Chữ tiêu đề và chữ nội dung dùng hai font khác nhau.
- Nút/badge bo nhiều; card bo 12–16 px.
- Shadow nhẹ, có sắc ấm ở light mode.

### Logo (06/12/2026)

Chủ dự án chốt phương án 2D trên bản vẽ Claude Design: một khung ảnh bo góc
và nút phát video bước ra từ góc dưới bên phải, cả hai đều vẽ bằng nét
(độ dày 24 trên khung 200). Ý nghĩa: chụp ảnh và quay phim trong một nơi.

- Hình nằm ở `src/components/brand/logo-mark.tsx`. Chỗ nút phát cắt ngang
  khung được khoét bằng `mask`, không tô màu nền, nên logo đặt trên nền nào
  cũng đúng.
- Màu lấy từ hai token `--logo-ink` (khung) và `--logo-accent` (nút phát).
  Từ 09/12/2026: khung rêu sẫm `--green-900` (tối: `--text-primary`), nút
  phát hổ phách `--brand-highlight` (`#B97D33`, tối `#E0B06C`).
- Chữ "Fgrapher" cạnh logo (`logo-full.tsx`) đặt bằng **Lexend** đậm 600,
  không dùng Bricolage như tiêu đề: nét tròn, đều của Lexend hợp với logo.
- `FrameMark` (ô trống chờ ảnh) dùng cùng hình, một màu theo chữ xung quanh.
- Biểu tượng tab (`src/app/icon.svg` và `favicon.ico` 16, 32, 48 px) là logo
  khung kem `#F3F1EA` và nút phát hổ phách `#E0B06C` trên ô rêu sẫm
  `#1F3D34`, giống nhau ở trình duyệt sáng lẫn tối (bố cục chủ dự án chọn
  07/12/2026, màu đổi 09/12/2026). `apple-icon.png` (180 px, màn hình chính
  iPhone) là cùng hình, ô rêu sẫm tràn viền. Hai tệp PNG/ICO được vẽ lại từ
  `icon.svg` bằng `sharp`.

## 2. Thang màu

| Mức | Xanh (`--green-*`) | Vàng (`--gold-*`) |
| --- | ------------------ | ----------------- |
| 50  | `hsl(168 40% 96%)` | `hsl(38 55% 96%)` |
| 100 | `hsl(168 40% 90%)` | `hsl(38 55% 90%)` |
| 200 | `hsl(168 38% 80%)` | `hsl(38 50% 80%)` |
| 300 | `hsl(168 36% 66%)` | `hsl(38 48% 70%)` |
| 400 | `hsl(168 38% 50%)` | `hsl(38 46% 60%)` |
| 500 | `hsl(168 45% 36%)` | `hsl(38 44% 52%)` |
| 600 | `hsl(168 50% 26%)` | `hsl(38 46% 44%)` |
| 700 | `hsl(168 55% 20%)` | `hsl(38 48% 36%)` |
| 800 | `hsl(168 58% 15%)` | `hsl(38 50% 28%)` |
| 900 | `hsl(168 60% 11%)` | `hsl(38 52% 20%)` |
| 950 | `hsl(168 62% 7%)`  | —                 |

`--neutral-*` là thang xám ấm dùng cho chữ và bề mặt. `--neutral-0` là
`#ffffff`.

## 3. Token theo ý nghĩa

Thay vì dùng trực tiếp “green-800” ở mọi nơi, token theo ý nghĩa cho biết màu đó
đang phục vụ vai trò gì. Nhờ vậy dark mode có thể đổi giá trị mà component không
cần đổi class.

| Token              | Light mode         | Dark mode          |
| ------------------ | ------------------ | ------------------ |
| `--bg-page`        | `hsl(30 20% 98%)`  | `hsl(30 10% 7%)`   |
| `--bg-surface`     | `#ffffff`          | `hsl(30 9% 11%)`   |
| `--bg-sunken`      | `hsl(30 15% 95%)`  | `hsl(30 9% 9%)`    |
| `--bg-inverse`     | `hsl(168 60% 11%)` | `hsl(168 62% 7%)`  |
| `--surface-card`   | `#ffffff`          | `hsl(30 9% 12%)`   |
| `--text-primary`   | `hsl(30 15% 11%)`  | `hsl(30 15% 95%)`  |
| `--text-secondary` | `hsl(30 8% 38%)`   | `hsl(30 8% 70%)`   |
| `--text-tertiary`  | `hsl(30 7% 52%)`   | `hsl(30 7% 55%)`   |
| `--text-on-brand`  | `#ffffff`          | `hsl(168 62% 7%)`  |
| `--text-link`      | `hsl(168 55% 20%)` | `hsl(38 48% 70%)`  |
| `--border-subtle`  | `hsl(30 12% 90%)`  | `hsl(30 6% 20%)`   |
| `--border-default` | `hsl(30 10% 82%)`  | `hsl(30 6% 27%)`   |
| `--border-strong`  | `hsl(30 8% 68%)`   | `hsl(30 6% 36%)`   |
| `--border-focus`   | `hsl(38 44% 52%)`  | `hsl(38 46% 60%)`  |
| `--brand-primary`  | `hsl(168 58% 15%)` | `hsl(168 38% 50%)` |
| `--brand-accent`   | `hsl(38 46% 60%)`  | Giữ nguyên         |

`--text-on-brand` và `--text-link` có giá trị riêng theo theme; không thay bằng
một màu trong thang chỉ vì nhìn gần giống.

### Màu trạng thái

| Token               | Light mode                              | Dark mode                               |
| ------------------- | --------------------------------------- | --------------------------------------- |
| `--success` / `-bg` | `hsl(168 50% 26%)` / `hsl(168 40% 96%)` | `hsl(168 36% 66%)` / `hsl(168 40% 14%)` |
| `--warning` / `-bg` | `hsl(32 88% 34%)` / `hsl(35 90% 96%)`   | `hsl(35 85% 62%)` / `hsl(35 60% 14%)`   |
| `--danger` / `-bg`  | `hsl(6 70% 46%)` / `hsl(6 70% 96%)`     | `hsl(6 75% 64%)` / `hsl(6 50% 15%)`     |
| `--info` / `-bg`    | `hsl(205 65% 38%)` / `hsl(205 65% 96%)` | `hsl(205 70% 65%)` / `hsl(205 50% 15%)` |

Không chỉ dùng màu để truyền đạt trạng thái; thêm chữ hoặc icon để người mù màu vẫn
hiểu.

## 4. Kiểu chữ

```css
--font-display: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
--font-body: "Lexend", ui-sans-serif, system-ui, sans-serif;
--font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;
```

Từ 17/11/2026: thân bài là **Lexend** (thay Plus Jakarta Sans; Rubik của
Sentry không có dấu tiếng Việt), tiêu đề là **Bricolage Grotesque** đậm 700.
IBM Plex Mono chỉ có bộ chữ Latin, nên chữ tiếng Việt không đặt bằng mono.

| Token                  | Giá trị                                 |
| ---------------------- | --------------------------------------- |
| `--text-display-2xl`   | `700 4rem/1.05 var(--font-display)`     |
| `--text-display-xl`    | `700 3rem/1.08 var(--font-display)`     |
| `--text-display-lg`    | `700 2.25rem/1.12 var(--font-display)`  |
| `--text-display-md`    | `700 1.75rem/1.2 var(--font-display)`   |
| `--text-display-sm`    | `600 1.625rem/1.2 var(--font-display)`  |
| `--text-heading-xl`    | `600 1.625rem/1.25 var(--font-display)` |
| `--text-heading-lg`    | `600 1.5rem/1.3 var(--font-display)`    |
| `--text-heading-md`    | `600 1.25rem/1.35 var(--font-body)`     |
| `--text-heading-sm`    | `600 1.0625rem/1.5 var(--font-body)`    |
| `--text-body-lg`       | `400 1.0625rem/1.55 var(--font-body)`   |
| `--text-body-md`       | `400 1rem/1.6 var(--font-body)`         |
| `--text-body-sm`       | `400 0.875rem/1.6 var(--font-body)`     |
| `--text-caption`       | `500 0.875rem/1.5 var(--font-body)`     |
| `--text-caption-upper` | `600 0.875rem/1.4 var(--font-body)`     |
| `--text-meta`          | `500 0.75rem/1.45 var(--font-body)`     |

Độ đậm trong bảng là mặc định. Lớp độ đậm đặt kèm (`text-body-md
font-semibold`) sẽ thắng: mỗi lớp `text-*` đọc biến `--tw-font-weight` của
Tailwind trước khi rơi về số trong bảng. Trước 17/11/2026 lớp độ đậm bị bỏ
qua (mọi nút bấm hiện chữ 400), trừ khi viết `font-semibold!`.

Cỡ chữ đã được tăng để chữ Việt có dấu không bị chật dòng và nội dung thường đạt
ngưỡng dễ đọc. Chữ phụ không nên nhỏ hơn 14 px; nội dung chính nên từ 16 px. Luôn
kiểm tra tương phản thực tế trên cả light và dark mode.

## 5. Khoảng cách, bo góc và bóng

Thang khoảng cách `--space-1` đến `--space-14`:

```text
2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128 px
```

```css
--radius-none: 0px;
--radius-sm: 8px;
--radius-md: 12px;
--radius-lg: 16px;
--radius-xl: 20px;
--radius-pill: 999px;
```

| Token bóng       | Light mode                         | Dark mode                      |
| ---------------- | ---------------------------------- | ------------------------------ |
| `--shadow-sm`    | `0 1px 2px rgba(18,16,10,0.06)`    | `0 1px 2px rgba(0,0,0,0.4)`    |
| `--shadow-md`    | `0 4px 14px rgba(18,16,10,0.08)`   | `0 4px 14px rgba(0,0,0,0.45)`  |
| `--shadow-lg`    | `0 14px 36px rgba(18,16,10,0.14)`  | `0 14px 36px rgba(0,0,0,0.55)` |
| `--shadow-focus` | `0 0 0 3px hsl(38 44% 52% / 0.35)` | Giữ nguyên                     |

## 6. Mẫu component

### Điều hướng

Logo ở trái, link chính ở giữa và nhóm hành động ở phải. Navigation sticky phải có
độ tương phản rõ, focus bằng bàn phím và menu mobile không làm render trùng những
component có polling.

Kích thước, thứ tự menu và chuyển động của thanh đầu trang theo mục 10.

### Vùng mở đầu (hero)

Dùng nền `--bg-inverse`, tiêu đề sáng và màu vàng cho điểm nhấn. Search bar cần
label/accessible name, focus rõ và không phụ thuộc placeholder để giải thích input.

### Card hồ sơ/sản phẩm

Ảnh ở trên, thông tin chính ở dưới. Tên dài phải clamp; badge vai trò không được ép
nhỏ; card trong cùng grid nên có chiều cao ổn định. Ảnh có kích thước khai báo và
thumbnail phù hợp để tránh layout shift.

### Nút

| Biến thể             | Cách dùng                    |
| -------------------- | ---------------------------- |
| Primary vàng         | Hành động chính của vùng     |
| Secondary viền       | Hành động quan trọng thứ hai |
| Ghost/text           | Hành động nhẹ hoặc link      |
| Filter pill active   | Bộ lọc đang chọn             |
| Filter pill inactive | Bộ lọc chưa chọn             |

Mỗi vùng chỉ nên có một hành động chính nổi bật. Trạng thái disabled phải có lý do
hoặc hướng dẫn khi người dùng có thể tự khắc phục.

## 7. Cách token được ánh xạ vào code

- Thang `--green-*`, `--gold-*`, `--neutral-*` được đăng ký trong Tailwind v4
  và cố ý ghi đè palette trùng tên.
- Semantic token giữ tên đầy đủ. Ví dụ `--bg-surface` dùng utility
  `bg-bg-surface`; `--text-primary` dùng `text-text-primary`.
- Radius trùng với shadcn được đổi namespace thành
  `--fg-radius-sm/md/lg/xl`; dùng `rounded-[var(--fg-radius-md)]`.
- Shadow dùng custom property như `shadow-[var(--shadow-md)]`.
- Typography được khai báo bằng `@utility`, ví dụ `text-display-2xl`.
- Theme app dùng class `.dark` qua `next-themes`.

Không tự suy luận utility từ tên trong file thiết kế. Kiểm tra `globals.css` vì
shadcn và token thương hiệu có một số tên dễ va nhau.

## 8. Khi thêm hoặc sửa giao diện

- Dùng semantic token trước màu hardcode.
- Kiểm tra light/dark, mobile/desktop và focus keyboard.
- Dùng font/cỡ có sẵn trước khi tạo token mới.
- Không dùng chữ tertiary cho nội dung quan trọng nếu tương phản không đủ.
- Không dùng shadow/radius tuỳ ý khiến các màn hình mất nhất quán.
- So với UI Kit nhưng ưu tiên accessibility và trạng thái thật của component.

## 9. Bộ quy tắc rà soát 09/2026

Nguồn: `docs/design-reference/redesign-2026-09/templates/system-audit/`.

**Chuyển động** — chỉ 5 thời lượng, 3 đường cong:

| Token                                 | Dùng cho                                |
| ------------------------------------- | --------------------------------------- |
| `--fg-dur-150`                        | đổi màu, viền, nút                      |
| `--fg-dur-200`                        | nhấn, marker bản đồ, đóng sheet         |
| `--fg-dur-260`                        | thẻ, bước, tab, toast                   |
| `--fg-dur-320`                        | mở sheet, chuyển trang, tiêu đề section |
| `--fg-dur-400`                        | tráng ảnh (`animate-develop`)           |
| `--fg-ease-out` / `ease-fg-out`       | mọi thứ đi vào, nhấc lên                |
| `--fg-ease-in` / `ease-fg-in`         | đóng, rời trang                         |
| `--fg-ease-in-out` / `ease-fg-in-out` | kéo thả, trượt vị trí, gạch chân tab    |

Keyframe: `animate-develop` (chỉ ảnh), `animate-rise` (chỉ tiêu đề section),
`animate-page-in`, `animate-step-next` / `animate-step-back`,
`animate-pop` (chỉ biểu tượng vừa được bấm để lưu: nảy 260ms; biểu tượng đã
lưu sẵn khi mở trang thì không nảy),
`animate-fg-pulse` (skeleton, ngoại lệ duy nhất vượt 400ms).

**Trạng thái**

- Focus: vòng vàng 2px cách 2px (`focus-ring`, hoặc
  `focus-visible:outline-2 outline-offset-2 outline-border-focus`).
- Đang chọn: luôn `bg-brand-primary` + `text-text-on-brand`.
- Hết chỗ là thông tin: gạch ngang hoặc viền đứt, giữ `text-text-tertiary`;
  chỉ thứ thật sự bị khoá mới giảm opacity .5.
- Hover: nút nhấc 1px, thẻ bấm được nhấc 2px; nhấn thu 0,98.

**Token mới**: `--fg-scrim` (lớp phủ dưới chữ trên ảnh, `bg-scrim`),
`--fg-backdrop` (nền sau dialog/sheet), `--fg-image-ring` (viền trong của
ảnh), `--surface-raised` (menu mở trên sheet/dialog), `--brand-primary-hover`,
`text-meta` (12px — cỡ nhỏ nhất được dùng). Ô nhập dùng `border-strong`
(`src/components/ui/field-control.ts`) để viền đạt 3:1.

**Component dùng chung mới**: `FgImage`, `ChoiceCard`/`ChoiceCardGroup`,
`EmptyState`/`ErrorState`, `StickyActionBar`, `SectionNav`, `StepProgress`
(trong `progress.tsx`) ở `src/components/ui/`; `AvailabilityCalendar`,
`TimeSlotGrid`, `BookingSummary`, `BookingStatusBadge` ở
`src/components/booking/`. Giờ vàng tính từ tọa độ trong `src/lib/sun.ts`.

## 10. Tham chiếu Airbnb (đo 03/12/2026)

Chủ dự án yêu cầu lấy Airbnb làm chuẩn về kích thước component, thanh đầu trang,
cách xếp menu, nét biểu tượng, điều hướng và chuyển động khi cuộn. Số bên dưới đo
trực tiếp trên airbnb.com.vn ở 1440×900 và 390×844. Chỉ lấy kích thước, bố cục và
nhịp chuyển động; không dùng logo, hình minh hoạ hay bộ biểu tượng của họ.

| Thành phần             | Airbnb                                  | Fgrapher áp dụng                                  |
| ---------------------- | --------------------------------------- | ------------------------------------------------- |
| Chữ tab trên thanh đầu | 14px, đậm 500, xám; tab đang ở màu đậm  | `text-body-sm font-medium!`, không đổi độ đậm     |
| Dấu tab đang ở         | gạch 2px trượt sang tab mới, 300ms      | gạch 2px trượt, `--fg-dur-320`, `ease-fg-in-out`  |
| Nút tròn cuối thanh    | 40px, nền xám nhạt, biểu tượng 16–20px  | `size-10 bg-bg-sunken`: tài khoản và menu         |
| Bảng menu              | rộng 265px, bo 12px, hàng 36px chữ 14px | rộng 272px, `--fg-radius-md`, hàng 40px           |
| Ô tìm kiếm lớn         | cao 66px                                | cao 68px (trước đây 84px)                         |
| Ô tìm kiếm thu gọn     | cao 46–48px, hiện khi ô lớn đã cuộn qua | cao 48px, chỉ ở trang chủ                         |
| Tiêu đề hàng thẻ       | 20px / 18px trên điện thoại             | `text-heading-md` / `text-heading-sm`             |
| Thẻ trong hàng         | 7 thẻ một hàng, bo 20px, cách nhau 12px | 6 thẻ từ 1280px, bo `--fg-radius-xl`, `gap-3`     |
| Thẻ trên điện thoại    | khoảng 2,2 thẻ một màn hình             | `w-[44%]`: 2,3 thẻ (trước đây 1,5)                |
| Chữ trên thẻ           | tên 13px, hai dòng dưới 12px            | tên `text-body-sm`, hai dòng dưới `text-meta`     |
| Nút lưu trên ảnh       | biểu tượng 24px viền trắng, không nền   | `variant="photo"`, vùng bấm vẫn 40px              |
| Nét biểu tượng         | 1,5px ở mọi cỡ; tab đang ở 2px          | quy tắc `.lucide` trong `globals.css`             |
| Thanh điều hướng dưới  | cao 65px, biểu tượng 24px, chữ 10px     | cao 65px, biểu tượng riêng 26px, chữ 11px         |
| Tab dịch vụ            | biểu tượng minh hoạ trên tên, gạch dưới | biểu tượng riêng 32px trên tên, gạch 2px (mục 11) |

**Thanh đầu trang (từ 768px).** Logo bên trái, các mục ở giữa, bên phải là lời mời
làm nhà cung cấp, các biểu tượng tiện ích rồi hai nút tròn: tài khoản (dẫn tới
bảng điều khiển, hoặc trang đăng nhập với khách) và menu. Ngôn ngữ và giao diện
sáng/tối nằm trong menu, không còn quả địa cầu riêng.

**Thứ tự menu.** Đã đăng nhập: lịch đặt, tin nhắn, đã lưu, bảng ý tưởng (và hồ sơ
công khai với nhà cung cấp) · bảng điều khiển, cài đặt, thanh toán, ngôn ngữ và
giao diện, trợ giúp · lời mời làm nhà cung cấp (chỉ với khách hàng) · đăng xuất
luôn ở cuối. Khách: ngôn ngữ và giao diện, trợ giúp · lời mời làm nhà cung cấp ·
giới thiệu · đăng nhập, đăng ký. Hàng chạy sát hai mép bảng, các nhóm cách nhau
bằng một vạch ngắn.

**Khi cuộn.** Ở trang chủ, khi ô tìm kiếm lớn đã đi khuất dưới thanh đầu trang,
các tab trượt lên và mờ đi, ô tìm kiếm thu gọn trượt vào thay (`--fg-dur-320`,
`ease-fg-out`). Bấm vào nó thì trang về đầu và con trỏ nằm trong ô tìm kiếm lớn.
Phần đang ẩn mang `inert` nên bàn phím không chạm tới.

**Thanh điều hướng dưới (dưới 768px).** Có ở các trang để duyệt: trang chủ, Tìm
kiếm F, Địa điểm chụp, Chợ F, Cộng đồng F, Đặt lịch F (`src/lib/site-tab-bar.ts`).
Trượt khỏi màn hình khi đọc xuống, trở lại khi cuộn ngược lên 12px, luôn hiện ở
đầu trang. Không có ở trang hồ sơ (đã có thanh đặt lịch), bản đồ và các biểu mẫu.

**Nét biểu tượng.** Biểu tượng để nguyên độ dày mặc định của thư viện được vẽ
1,5px trên màn hình ở mọi cỡ (trước đây 1,3px ở cỡ 16 và 2px ở cỡ 24). Biểu tượng
tự đặt `strokeWidth` thì giữ nguyên. Cả hai thanh dưới (trang công khai và bảng
điều khiển) nay dùng bộ biểu tượng riêng ở mục 11, nên không còn nơi nào dùng lớp
`stroke-[2px]` cho tab đang ở.

**Thẻ nghệ sĩ mở ở tab mới trên máy tính (chủ dự án duyệt 04/12/2026).** Như thẻ
chỗ ở của Airbnb: danh sách đang so sánh, cùng bộ lọc và vị trí đã cuộn tới, ở
nguyên chỗ cũ. “Máy tính” là cửa sổ từ 768px và dùng chuột
(`src/hooks/use-is-computer.ts`); điện thoại và máy tính bảng vẫn mở tại chỗ.
Một thành phần giữ quy tắc này, `src/components/cards/profile-card-link.tsx`, dùng
cho thẻ ở Tìm kiếm F, các hàng ở trang chủ, trang Đã lưu, danh sách chia sẻ,
trang theo tỉnh và nút “Xem hồ sơ” trên Bản đồ F. Trình đọc màn hình được báo
“(mở trong tab mới)”. Hiệu ứng màn trập không chạy khi trang cũ ở lại.

**Lề trang 48px từ 1280px (chủ dự án duyệt 04/12/2026).** Mọi khung trang trước
đây có lề 32px (`px-8`) nay thêm `xl:px-12`: thanh đầu trang, chân trang, các
trang công khai và bảng điều khiển, để mép trái của chúng vẫn thẳng một hàng.
Dưới 1280px giữ 32px, vì ở 1024px thêm 32px lề là mất đúng một cột thẻ. Hàng
chạy sát mép màn hình (hàng nghệ sĩ ở trang chủ, thanh nhanh của Chợ F) lùi theo
đúng 48px. Không đổi: các luồng có thanh riêng (đặt lịch, đăng yêu cầu, viết
đánh giá), trang quản trị, và các khung hẹp dưới 1280px (bảng giá, giỏ hàng).
Hàng công cụ của Tìm kiếm F (ba chế độ xem, ô từ khoá, sắp xếp, nút bản đồ)
ngắn đi 32px ở máy 1280px, nên ô từ khoá nay là phần co lại (256px khi đủ chỗ,
tới 112px khi thiếu) thay vì để “Album dự án” trượt xuống dưới ô đó như trước.
`src/lib/__tests__/desktop-habits.test.ts` giữ cả hai quy tắc.

## 11. Biểu tượng riêng có chuyển động (04/12/2026)

Bộ biểu tượng vẽ riêng cho Fgrapher trên Claude Design, chủ dự án duyệt ngày
04/12/2026. Không lấy từ thư viện nào và không phỏng theo hình của Airbnb. Mã nằm
ở `src/components/icons/`, kiểu dáng và chuyển động ở cuối `src/app/globals.css`
(các quy tắc `.fg-icon`, khung hình `fg-ico-*`).

**Cách vẽ.** Mỗi biểu tượng nằm trong ô vuông 48 đơn vị: nét viền màu chữ chính,
một mảng nền nhạt pha từ màu nhấn, và đúng một chi tiết màu nhấn là thứ chuyển
động (đèn nháy, màn trập, cây cọ…). Nét dày 2,5 đơn vị và co theo cỡ vẽ; ở cỡ
nhỏ (thanh dưới) đặt `[--fg-icon-stroke:3]` cho nét đủ đậm.

**Khi nào chuyển động.** Một lần, khoảng một giây, rồi đứng yên: khi tab được
chọn (lớp `fg-icon-on` trên phần tử cha, nên cũng chạy lúc trang vừa mở) hoặc
khi chuột đi qua (lớp `fg-icon-hover`, chỉ trên thiết bị có chuột). Người bật
“giảm chuyển động” thấy hình đứng yên. Không cần JavaScript.

**Màu nền.** Mảng nhạt được pha vào màu của thứ nằm dưới biểu tượng. Mặc định là
màu thẻ; đặt trên nền khác thì khai báo, ví dụ `[--fg-icon-bg:var(--bg-page)]`,
nếu không sẽ thấy một ô vuông lệch màu.

| Nơi dùng                                     | Thành phần                                    | Cỡ         |
| -------------------------------------------- | --------------------------------------------- | ---------- |
| Tab dịch vụ ở trang chủ                      | `ServiceIcon`                                 | 40px       |
| Ô chọn dịch vụ trong thanh tìm ở trang chủ   | `ServiceIcon`                                 | 28px       |
| Dải vai trò của Tìm kiếm F và Bản đồ F       | `ServiceIcon` + `ChipRail`                    | 32px       |
| Thanh điều hướng dưới (trang công khai)      | `NavMotionIcon`                               | 26px       |
| Ô phong cách ở trang chủ                     | `StyleIcon`                                   | 28px       |
| Tab trên thanh đầu trang (từ 768px)          | `TAB_ICONS` trong `web-nav.tsx`               | 28px       |
| Nút tin nhắn và chuông trên thanh đầu trang  | `NavMotionIcon`, `FeatureIcon`                | 24px       |
| Các hàng của trình đơn tài khoản             | `FeatureIcon`, `NavMotionIcon`, `ServiceIcon` | 22px       |
| Ba cam kết dưới tiêu đề trang chủ (từ 768px) | `FeatureIcon`                                 | 20px       |
| Tiêu đề “Bộ lọc” và nút bộ lọc của Bản đồ F  | `FeatureIcon`                                 | 24px, 20px |
| Các hàng phong cách trong bộ lọc Tìm kiếm F  | `StyleIcon`, không có thì `ServiceIcon`       | 22px       |
| Nút theo dõi, lưu, chia sẻ ở trang hồ sơ     | `FeatureIcon`, `NavMotionIcon`                | 22px       |
| Thanh bên của bảng điều khiển, tấm “Thêm”    | `DashboardNavIcon`                            | 22px       |
| Thanh dưới của bảng điều khiển               | `DashboardNavIcon`                            | 26px       |
| Các hàng của trang “Tiện ích khác”           | `DashboardNavIcon`                            | 24px       |
| Nhóm áp dụng ở trang bảng giá                | `ServiceIcon` trong ô 48px                    | 32px       |
| Các vai trò ở Cài đặt → Vai trò              | `ServiceIcon`, `NavMotionIcon`, `FeatureIcon` | 28px       |

Mục chưa chọn hiện ở 65–70% độ đậm, mục đang chọn ở màu đầy đủ. Dải vai trò có
biểu tượng thì mỗi mục là biểu tượng trên tên, gạch 2px dưới mục đang chọn; dải
không có biểu tượng (`ChipRail` không truyền `icon`) vẫn là các viên thuốc như cũ.

**Trên máy tính (04/12/2026).** Chủ dự án yêu cầu đưa bộ phong cách và bộ điều
hướng lên giao diện máy tính, đúng công dụng ghi trên bản vẽ.

- Tab ở thanh đầu trang: biểu tượng nằm **trên** tên, như các dải vai trò. Đặt
  cạnh tên thì mỗi tab rộng thêm 28px và cả hàng tràn khỏi màn hình 1180–1440px;
  đặt trên tên thì hàng không rộng hơn trước và thanh vẫn cao 80px.
- Trình đơn tài khoản: hàng nào trước đây có biểu tượng thì nay là biểu tượng
  riêng. Bản vẽ gốc thiếu bốn cái cho trình đơn và một cái cho tab Giới thiệu F
  nên đã vẽ thêm cùng kiểu: `board`, `card`, `globe`, `help`, `about`.
- Chuông: bỏ chấm báo trên bản vẽ, vì chỗ đó là số thông báo thật.
- Bộ lọc phong cách: phong cách nào có hình riêng thì dùng hình đó; chưa có thì
  dùng biểu tượng của dịch vụ nó thuộc về (“Cô dâu” là phong cách trang điểm nên
  hiện thỏi son), để một danh sách lẫn nhiều loại vẫn thẳng hàng. Danh sách mà
  không phong cách nào có hình riêng (trang điểm, studio, người mẫu khi chọn
  riêng) thì để trơn như cũ, tránh một hình lặp suốt cột. Đã vẽ thêm
  `COMMERCIAL` và `DOCUMENTARY` để danh sách của nhiếp ảnh gia và quay phim đủ
  hình.
- Nút lưu và theo dõi ở trang hồ sơ: chỉ có viền khi chưa lưu, tô màu nhấn khi
  đã lưu (`[--fg-icon-accent:transparent]` cho trạng thái chưa lưu).

**Bảng điều khiển, bảng giá, cài đặt vai trò (chủ dự án duyệt 04/12/2026).**

- Trình đơn của bảng điều khiển lấy hình từ một chỗ,
  `src/components/layout/nav-icons.tsx`: mỗi mục của `lib/dashboard-nav.ts` một
  hình, và là cùng hình mà thanh đầu trang và trình đơn tài khoản dùng cho cùng
  nơi đó (Tin nhắn, Đã lưu, Cài đặt, Bảng ý tưởng, Thông báo, Địa điểm chụp, Chợ
  F). Thêm mục mới mà chưa có hình thì mã không biên dịch.
- Sáu mục chưa có hình nên đã vẽ thêm cùng kiểu: `home` (Hôm nay, Tổng quan),
  `jobs` (Tìm việc), `requests` (Yêu cầu của tôi), `add` (Đăng yêu cầu),
  `orders` (Đơn hàng), `admin` (Quản trị, và vai trò quản trị ở trang vai trò).
- Hàng đang ở có nền xanh nhạt, nên mảng nhạt của hình được pha từ chính màu đó
  (`[--fg-icon-bg:var(--success-bg)]`); hàng khác pha từ nền trang, và từ nền
  chìm khi chuột đi qua. Tấm “Thêm” trên điện thoại nằm trên thẻ nên pha từ màu
  thẻ.
- Nút “Thêm” ở thanh dưới là một tab như các tab khác: hình bốn ô, sáng lên khi
  tấm đang mở hoặc đang ở một trang trong tấm.
- Trang bảng giá và trang vai trò hiện mỗi dịch vụ bằng đúng hình mà trang chủ
  và Tìm kiếm F dùng; Khách hàng dùng hình tài khoản.

**Còn dùng biểu tượng nét của thư viện:** huy hiệu “đã xác minh” nhỏ trên thẻ và
hồ sơ, nút lưu trên ảnh của thẻ, trình đơn trên điện thoại, các biểu tượng bên
trong từng trang của bảng điều khiển, và mọi biểu tượng tiện ích (tìm, đóng, mũi
tên, giỏ hàng).
Bản vẽ gốc có 40 biểu tượng, tất cả đã ở trong mã và đều đang được dùng; mã có
thêm 13 cái vẽ sau (11 tính năng, 2 phong cách), tổng 53. Riêng la bàn “Khám phá”
chỉ có ở thanh dưới của điện thoại: trên máy tính logo là đường về trang chủ.
`src/lib/__tests__/motion-icons.test.ts` giữ các quy tắc trên.
