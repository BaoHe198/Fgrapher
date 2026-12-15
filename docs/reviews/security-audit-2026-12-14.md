# Kiểm tra bảo mật, 14/12/2026

Phạm vi: code thay đổi từ sau đợt kiểm toán 16/11
(`security-audit-api-authorization-2026-11-16.md`), các vùng đợt đó chưa rà
(trang Server Component, `services/admin.ts`, `dashboard.ts`,
`product-reviews.ts`, `stock-alerts.ts`), toàn bộ luồng đăng nhập và phiên,
và phần xử lý dữ liệu đầu vào (XSS, SSRF, tải tệp, SQL, chuyển hướng,
webhook, cron). Chỉ đọc code và gọi GET thụ động vào production; không thử
tấn công production.

## Kiểm tra từ bên ngoài (production, 14/12)

- **Header bảo mật:** đủ cả HSTS 180 ngày, CSP, `X-Frame-Options: DENY`,
  `nosniff`, Referrer-Policy và Permissions-Policy. CSP còn cho phép
  `script-src 'unsafe-inline'`.
- **Đường dẫn không được lộ:** `/.env`, `/.git/config`, source map và
  `prisma/schema.prisma` đều trả 404 hoặc 403. `/api/health` chỉ trả
  `{"status":"ok"}`.
- **Truy cập khi chưa đăng nhập:** API riêng tư trả 401, `/admin` và
  `/dashboard` chuyển sang trang đăng nhập.
- **`pnpm audit --prod`:** 7 lỗ hổng (1 cao, 6 trung bình). Tất cả nằm trong
  công cụ lúc build (`@sentry/bundler-plugins`, cấu hình Prisma CLI), không
  chạy khi phục vụ trang. Next.js 16.4.6 không có cảnh báo.
- **Lịch sử git:** quét các mẫu chuỗi kết nối Supabase, khoá Stripe, Resend,
  AWS, Google, private key và `NEXTAUTH_SECRET`, không thấy gì.

## Phát hiện

Mỗi mục được kiểm chứng lại trong code sau khi trợ lý báo. Riêng mục 1 chưa
được dựng lại trên server chạy thật.

| #   | Mức                   | Vấn đề                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Vị trí                                                                                                                  | Sửa đề xuất                                                                                                                          |
| --- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Cao                   | 5 trang admin đọc dữ liệu mà không tự kiểm tra quyền, chỉ dựa vào `(admin)/layout.tsx`. Next.js render từng phân đoạn theo cây trạng thái router do client gửi lên, nên một tài khoản bất kỳ đã đăng nhập có thể nhận payload RSC của trang mà bỏ qua layout. Bị lộ: yêu cầu F Booking chờ duyệt kèm email khách, số liệu MRR/GMV, người đăng ký mới, điểm chụp chờ duyệt kèm email người gửi. Next.js tự cảnh báo điều này (`node_modules/next/dist/docs/01-app/02-guides/authentication.md`, "Layouts and auth checks"). | `(admin)/admin/page.tsx`, `service-requests/page.tsx`, `places/page.tsx`, `places/[id]/page.tsx`, `places/new/page.tsx` | Gọi `adminSessionForPage()` ở đầu từng trang, như CLAUDE.md đã quy định. Nên thêm `requireAdmin()` ngay trong các hàm service admin. |
| 2   | Trung bình            | Tải dữ liệu cá nhân (`POST /api/users/me/export`) trả nguyên các dòng booking của nhà cung cấp, gồm số điện thoại và địa chỉ của khách ở các yêu cầu chưa được nhận (PENDING, DECLINED, EXPIRED). Mọi luồng đọc khác đều che phần này.                                                                                                                                                                                                                                                                                     | `services/compliance.ts:144`                                                                                            | Lọc qua `redactContactInfo` / `bookingForViewer`, hoặc chỉ chọn các cột được phép.                                                   |
| 3   | Trung bình            | Đổi hoặc đặt lại mật khẩu không thu hồi phiên đăng nhập cũ. JWT còn hiệu lực tới 30 ngày.                                                                                                                                                                                                                                                                                                                                                                                                                                  | `services/password-reset.ts`, `api/users/me/password/route.ts`, `lib/auth.ts`, `lib/auth-helpers.ts`                    | Thêm `User.sessionVersion`, tăng khi đổi mật khẩu hoặc email, rồi so khớp trong `requireAuth()` và lúc làm mới JWT.                  |
| 4   | Trung bình            | Không giới hạn số lần đoán "mật khẩu hiện tại" ở đổi mật khẩu, đổi email và xoá tài khoản.                                                                                                                                                                                                                                                                                                                                                                                                                                 | `api/users/me/route.ts`, `api/users/me/password/route.ts`                                                               | `checkSharedRateLimit` theo người dùng, ví dụ 5 lần trong 15 phút.                                                                   |
| 5   | Trung bình            | Chữ ký tải tệp Cloudinary cấp cho mọi tài khoản ở các mục đích chat, account, payment, request, booking. Không giới hạn tần suất, cho cả video, không giới hạn dung lượng. Tệp không được gắn vào đâu thì không bị dọn, nên có thể bị dùng làm kho chứa miễn phí và đốt hạn mức.                                                                                                                                                                                                                                           | `api/upload/signature/route.ts`, `lib/media/cloudinary.ts`                                                              | Giới hạn tần suất, chỉ cho ảnh ở các mục đích không cần video, thêm cron dọn tệp không được tham chiếu.                              |
| 6   | Trung bình (vận hành) | `pnpm db:seed` không có bước `check-db-safety` như `db:push`/`db:reset`. Chạy nhầm trên production sẽ tạo `admin@test.com` / `Test1234!`.                                                                                                                                                                                                                                                                                                                                                                                  | `package.json`, `prisma/seed.ts`                                                                                        | Thêm `predb:seed`, và cho seed từ chối chạy trên production.                                                                         |
| 7   | Thấp                  | Đăng ký trước email của người khác: tài khoản chưa xác minh giữ mật khẩu của kẻ đăng ký. Nếu nạn nhân sau đó bấm link xác minh, kẻ đó đăng nhập được.                                                                                                                                                                                                                                                                                                                                                                      | `api/auth/register/route.ts`                                                                                            | Cho phép đăng ký lại đè lên tài khoản chưa xác minh, hoặc tự xoá tài khoản chưa xác minh sau 24 giờ.                                 |
| 8   | Thấp                  | Mật khẩu đặt lại chỉ cần 8 ký tự, yếu hơn lúc đăng ký. Không có độ dài tối đa (bcrypt bỏ qua phần sau byte thứ 72).                                                                                                                                                                                                                                                                                                                                                                                                        | `api/auth/reset-password/route.ts`                                                                                      | Dùng chung schema mật khẩu lúc đăng ký, thêm `.max(72)`.                                                                             |
| 9   | Thấp                  | Đăng nhập trả lời nhanh hơn khi email không tồn tại, nên đo thời gian là biết email có tài khoản hay không.                                                                                                                                                                                                                                                                                                                                                                                                                | `lib/auth.ts`                                                                                                           | So với một hash giả khi không có người dùng.                                                                                         |
| 10  | Thấp                  | Ai cũng khoá được đăng nhập bằng mật khẩu của một email đã biết, chỉ cần 8 lần sai trong 10 phút.                                                                                                                                                                                                                                                                                                                                                                                                                          | `lib/auth.ts`                                                                                                           | Chỉ đếm lần sai, kiểm tra Upstash đã cấu hình trên production.                                                                       |
| 11  | Thấp                  | PATCH gói dịch vụ không kiểm tra lại loại gói theo vai trò và gói đăng ký. Tên gói và tên hiển thị không giới hạn độ dài.                                                                                                                                                                                                                                                                                                                                                                                                  | `api/services/[id]/route.ts`                                                                                            | Áp dụng cùng kiểm tra như POST, thêm `.max()`.                                                                                       |
| 12  | Thấp                  | `website` của hồ sơ nhận được URL `javascript:`. Hiện chưa render thành link nên chưa khai thác được.                                                                                                                                                                                                                                                                                                                                                                                                                      | `lib/validations/profile.ts`                                                                                            | Chỉ chấp nhận `http(s)://`.                                                                                                          |
| 13  | Thấp                  | Danh sách đăng ký chờ (waitlist) công khai: không giới hạn tần suất, không có bước xác nhận email.                                                                                                                                                                                                                                                                                                                                                                                                                         | `api/waitlist/route.ts`                                                                                                 | Giới hạn tần suất, xác nhận hai bước.                                                                                                |
| 14  | Thấp                  | Tìm kiếm theo chữ không có LIMIT trong SQL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `services/search.ts`, `services/marketplace.ts`                                                                         | Thêm LIMIT.                                                                                                                          |
| 15  | Thấp                  | Lượt xem hồ sơ có thể bị script thổi lên.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `api/profiles/view/route.ts`                                                                                            | Lọc trùng phía server.                                                                                                               |
| 16  | Thấp                  | `remotePatterns` cho phép mọi tài khoản Cloudinary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `next.config.ts`                                                                                                        | Thêm `pathname: '/<cloud>/**'`.                                                                                                      |
| 17  | Thấp                  | "Nghệ sĩ gần điểm chụp" sắp xếp theo toạ độ thật, bỏ qua làm mờ vị trí. Chỉ thứ tự bị lộ, không có khoảng cách.                                                                                                                                                                                                                                                                                                                                                                                                            | `services/places.ts` (`providersNear`)                                                                                  | Tính khoảng cách từ điểm công khai.                                                                                                  |
| 18  | Thông tin             | Cần gia cố thêm: CSP còn `'unsafe-inline'` cho script; so `CRON_SECRET` chưa theo thời gian cố định; token lịch đồng bộ lưu dạng rõ; IP lấy từ `x-forwarded-for` đầu tiên (an toàn trên Vercel, không an toàn nếu đặt sau proxy khác).                                                                                                                                                                                                                                                                                     | —                                                                                                                       | —                                                                                                                                    |

## Đã kiểm và ổn

- **Phân quyền:**
  - API admin gọi `requireAdmin()` kiểm tra trực tiếp trong DB.
  - Cron gọi `requireCronSecret` và từ chối khi thiếu cấu hình.
  - Webhook MoMo/ZaloPay dùng HMAC `timingSafeEqual`, kiểm tra số tiền, xử lý chỉ một lần. Webhook Stripe dùng `constructEvent`.
- **Lịch làm việc và lịch đồng bộ:**
  - Token 256 bit.
  - Thông tin khách bị che trước khi nhà cung cấp nhận yêu cầu.
- **Địa chỉ studio và bản đồ:** chỉ hiện chính xác khi studio tự bật.
- **Giấy tờ tùy thân:**
  - Ảnh lưu `authenticated`.
  - Link xem có hạn 5 phút, mỗi lần xem ghi AuditLog.
  - Có cron xoá.
- **Đăng nhập và tài khoản:**
  - Google không tự liên kết tài khoản theo email.
  - Token đặt lại mật khẩu và xác minh email đều 256 bit, lưu dạng hash, dùng một lần.
  - Mật khẩu hash bằng bcrypt cost 12.
  - Cookie httpOnly, SameSite=Lax.
- **Dữ liệu đầu vào:**
  - Mọi `$queryRaw` đều tham số hoá.
  - JSON-LD được escape.
  - Template email escape dữ liệu người dùng.
  - Không có open redirect.
  - Không có SSRF: Vimeo và geocode chỉ gọi host cố định.
  - Zod loại bỏ trường lạ, nên không gán hàng loạt được role hay trạng thái xác minh.

## Chưa kiểm

- **Biến môi trường production:** đã đặt Upstash và `CRON_SECRET` chưa. Máy này không truy cập được Vercel.
- **Các API không đổi từ 16/11:** `/api/opportunities/*`, `/api/availability/*`.
- **Mạng xã hội sau feature flag:** đọc bài và bình luận chưa được rà sâu.

## Xử lý trong workspace

| Mục       | Thay đổi                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1–2       | Kiểm tra quyền tại năm trang quản trị và các truy vấn nhạy cảm liên quan. Bản tải dữ liệu dùng quy tắc ẩn thông tin liên hệ và địa điểm booking chung với luồng đọc.                                                                                                                                                                                                                                         |
| 3–4, 7–10 | Thu hồi phiên cũ khi đổi thông tin đăng nhập. Dùng chung giới hạn thử mật khẩu hiện tại. Chủ hộp thư đặt mật khẩu khi kích hoạt. Mật khẩu mới dùng chung quy tắc và trần 72 byte. Đăng nhập thực hiện bcrypt kể cả khi thiếu tài khoản và chỉ tính lần sai vào giới hạn theo cặp email và IP.                                                                                                                |
| 5         | Chữ ký theo từng tệp và loại nội dung. Giới hạn số chữ ký theo tài khoản, kiểm tra kích thước khai báo khi cấp và kiểm tra dữ liệu thực trước khi gắn. Cron dọn tài sản phát sinh từ chữ ký mới quá bảy ngày và chưa được gắn. Chữ ký Cloudinary không cam kết kích thước nhận vào, nên hạn mức của tài khoản Cloudinary vẫn là trần tại điểm nhận tệp. Kho tệp bỏ dở đã có trước bản sửa cần kiểm kê riêng. |
| 6         | Chặn seed demo trực tiếp và qua pnpm ngoài database dev cho phép.                                                                                                                                                                                                                                                                                                                                            |
| 11–13     | Kiểm tra lại vai trò và gói tại PATCH dịch vụ. Giới hạn độ dài tên và chỉ nhận URL HTTP(S) cho website hồ sơ. Waitlist xác nhận qua email và có giới hạn tần suất. Chỉ tính các dòng có `confirmedAt` là đã đồng ý nhận thông báo.                                                                                                                                                                           |
| 14–17     | Chặn tập kết quả SQL tìm kiếm theo chữ ở 2.500 ứng viên. Chống đếm lặp lượt xem ở máy chủ, thêm giới hạn đường dẫn ảnh Cloudinary, và dùng điểm công khai để xếp thứ tự nghệ sĩ gần điểm chụp.                                                                                                                                                                                                               |
| 18        | CSP cấp nonce cho script trên trang Next.js. Cron so bí mật bằng hàm thời gian cố định. Mã lịch được mã hoá, tra cứu bằng hash, và nâng cấp dần tại lượt đọc hoặc tối đa 100 dòng mỗi lần chạy cron. Ưu tiên header IP do Vercel cấp. Khi tự host, ingress phải ghi đè header riêng được cấu hình bằng `TRUSTED_CLIENT_IP_HEADER`.                                                                           |

Triển khai các migration qua dev và preview trước production. Cần kiểm tra
`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` và `CRON_SECRET` ở Vercel để
giới hạn lượt dùng chung và cron dọn tệp chạy đúng. Giữ `NEXTAUTH_SECRET` ổn định
giữa các lần deploy để tiếp tục giải mã liên kết lịch hiện có. Khi đổi khoá hoặc
quay lại code đọc token cũ, cần chuyển dữ liệu lịch bằng khoá cũ trước, hoặc cấp
lại liên kết lịch. Các mục khảo sát mở rộng ở phần “Chưa kiểm” cần một lượt audit
riêng nếu mở rộng phạm vi.

## Rà lại và kiểm thử, 15/12

Bản sửa trên được rà lại từng tệp, chạy thử bằng bản build production trên máy
nối với database dev, và chỉnh thêm bốn chỗ:

- **Đăng nhập:** thêm trần 50 lần sai mỗi giờ cho một email, tính từ mọi IP.
  Giới hạn theo cặp email và IP một mình không chặn được việc đoán mật khẩu một
  tài khoản từ nhiều IP.
- **Chữ ký tải tệp:** portfolio được 200 chữ ký mỗi 15 phút, các mục khác vẫn 30. Hộp tải album không giới hạn số tệp, nên mức 30 làm hỏng lượt tải 50 ảnh
  từ ảnh thứ 31.
- **Cron dọn tệp:** coi một tệp là đang dùng nếu bất kỳ cột địa chỉ ảnh nào
  chứa nó, không chỉ cột `publicId`. Có test buộc mọi bảng lưu ảnh mới phải được
  khai trong `services/unused-uploads.ts`. Tệp chưa gắn bị xoá sau 7 ngày, không
  phải 48 giờ như đề xuất ban đầu.
- **Lịch đồng bộ:** liên kết không giải mã được (dev và preview dùng chung
  database nhưng có thể khác `NEXTAUTH_SECRET`) hiện là "chưa có liên kết" thay
  vì lỗi trang.

Đã chạy thử trên máy:

- 10 trang công khai, 3 trang dashboard và 3 trang admin: một header CSP có nonce,
  React chạy, không lỗi trang. Khách thường vào `/admin` nhận 404.
- Đổi mật khẩu: cả hai phiên đang mở nhận 401, mật khẩu cũ không đăng nhập được.
- Sai mật khẩu hiện tại lần thứ 6 nhận 429.
- Một ảnh thử tải thật lên Cloudinary bằng chữ ký mới. Dùng lại chữ ký không ghi
  đè được. Cron dọn tệp đã xoá đúng ảnh đó.
- Xác minh email: chưa xác minh thì không đăng nhập được. Mật khẩu lúc đăng ký
  mất hiệu lực, chỉ mật khẩu đặt ở bước xác minh dùng được.

Còn tồn tại từ trước, không do bản sửa này: CSP báo chặn `eval` ở `/login`,
`/fmap` và `/shop`. Đây là thư viện thử `eval` rồi tự chuyển cách khác, trang
vẫn chạy. Có một bài trên `/community` lưu link YouTube làm ảnh.

`next.config.ts` chỉ cho ảnh Cloudinary của đúng cloud trong
`NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, đọc lúc build. Biến này phải có trên Vercel
khi build, nếu không mọi ảnh Cloudinary qua `next/image` sẽ hỏng. Kiểm tra trên
bản preview trước khi lên production.
