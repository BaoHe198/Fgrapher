# Phạm vi MVP của Fgrapher

Tài liệu này phân biệt phần đang phục vụ MVP, phần có code nhưng đang tắt và phần chưa
xây. Nó giúp tránh vô tình quảng bá hoặc vận hành một tính năng chưa sẵn sàng.

Nguồn kiểm tra:

- `src/lib/env.ts` và `src/lib/features.ts`: feature flag;
- `docs/FEATURES.md`: hành vi hiện tại;
- code/test: nguồn quyết định cuối cùng.

## 1. Mục tiêu MVP

MVP tập trung vào việc giúp khách tìm và làm việc với người cung cấp dịch vụ sáng tạo:

1. đăng ký và xác minh tài khoản;
2. tạo vai trò/hồ sơ;
3. KYC và kiểm duyệt media;
4. tìm kiếm nhà cung cấp;
5. đặt lịch hoặc đăng yêu cầu dịch vụ;
6. nhắn tin;
7. đánh giá sau booking;
8. admin vận hành nền tảng.

## 2. Vai trò

| Vai trò         | Trong MVP? | Ghi chú                                   |
| --------------- | ---------- | ----------------------------------------- |
| `CUSTOMER`      | Có         | Tìm, booking, đăng yêu cầu                |
| `PHOTOGRAPHER`  | Có         | Hồ sơ và dịch vụ                          |
| `VIDEOGRAPHER`  | Có         | Hồ sơ và dịch vụ                          |
| `MAKEUP_ARTIST` | Có         | Hồ sơ và dịch vụ                          |
| `MODEL`         | Có         | Có yêu cầu tuổi/KYC/an toàn riêng         |
| `STUDIO`        | Có         | Hồ sơ và dịch vụ                          |
| `ADMIN`         | Có         | Chỉ cấp thủ công, không phải role tự chọn |
| `CAMERA_SHOP`   | Tắt        | Thuộc marketplace                         |

Role vẫn có thể tồn tại trong enum/database khi feature tắt để giữ dữ liệu và tránh
migration phá huỷ. Server phải chặn tạo mới và bề mặt công khai tương ứng.

## 3. Phần đang nằm trong MVP

- Auth: credentials, Google OAuth, email verification, password reset.
- Age gate, consent và tài khoản nhiều vai trò.
- Hồ sơ công khai, location/vùng phục vụ và publish gate.
- Album/portfolio, Cloudinary, moderation và thùng rác.
- Browse/search và saved profile.
- "Danh sách đã lưu" (thêm 03/12/2026): người đã đăng nhập xếp các nghệ sĩ đã
  lưu vào danh sách tự đặt tên (`SavedList`, bảng `saved_lists`, tối đa 20
  danh sách mỗi tài khoản; `saved_profiles.listId`, mỗi nghệ sĩ ở nhiều nhất
  một danh sách), xem tại `/saved`. Một danh sách có thể chia sẻ bằng đường
  liên kết `/lists/<token>`: chỉ có khi chủ danh sách bấm tạo, tắt được bất
  cứ lúc nào, người xem thấy tên danh sách và các nghệ sĩ đang công khai,
  không thấy ai lập danh sách; trang này không cho công cụ tìm kiếm lập chỉ
  mục. Tên danh sách là dữ liệu cá nhân: có trong xuất dữ liệu (không kèm mã
  của đường liên kết) và bị xoá khi xoá tài khoản.
- "Đã xem gần đây" (thêm 03/12/2026): tối đa 12 hồ sơ vừa mở, chỉ lưu trong
  trình duyệt của người xem (`localStorage`, khoá `fg-recently-viewed`),
  không lưu trên máy chủ và không cần tài khoản; người xem tự xoá được. Đã
  được nêu ở mục 12 của trang Chính sách bảo mật (`/privacy#da-xem-gan-day`,
  chủ dự án duyệt 04/12/2026); phiên bản chính sách vì thế lên
  `2026-12-04-v2`, nên thông báo cookie hỏi lại mọi người một lần. Đoạn văn
  này, như cả trang, vẫn chờ luật sư rà soát.
- "Bảng ý tưởng" (thêm 16/11/2026): khách đã đăng nhập ghim từng tấm ảnh
  portfolio vào bảng riêng (`SavedMedia`, bảng `saved_media`, tối đa 200
  ảnh mỗi tài khoản), xem tại `/moodboard`, rồi gửi cho nghệ sĩ bằng tin
  nhắn soạn sẵn. Chỉ ghim được ảnh đang công khai và bảng luôn đọc qua cùng
  bộ lọc công khai với tìm kiếm (`publicPhotoWhere` trong
  `services/search.ts`), nên ảnh bị gỡ/từ chối sẽ tự biến mất khỏi bảng. Là
  dữ liệu cá nhân (người dùng thích ảnh của ai): có trong xuất dữ liệu và
  bị xoá khi xoá tài khoản.
- "Phòng tối" trên trang chủ (thêm 16/11/2026): `GET /api/darkroom` trả một
  ảnh công khai ngẫu nhiên, cùng bộ lọc công khai đó, giới hạn theo IP.
- Dịch vụ, availability, blocked date và booking.
- Service request, matching và offer.
- Messaging bằng polling, block/report.
- Review gắn với booking.
- Notification trong app và email outbox.
- KYC/verification, retention và audit.
- Admin cho user, report, moderation, verification, compliance.
- Cache có kiểm soát cho một số dữ liệu công khai.
- Test, CI, deploy và vận hành production.

## 4. Marketplace đang tắt

`MARKETPLACE_ENABLED=false` mặc định.

Phần giữ lại trong code/schema:

- `Product`, `ProductImage`, `CartItem`, `Order`, `OrderItem`, `StockAlert`
  ("Báo cho tôi khi có hàng", thêm 01/10/2026 — có trong xuất dữ liệu và bị
  xoá khi xoá tài khoản); tình trạng sản phẩm có 5 mức, mức thứ năm là
  `AVERAGE` ("Trung bình"), luôn hiển thị là do người bán tự khai;
- service/API sản phẩm, cart, order;
- trang `/shop`, `/cart`, `/checkout`;
- dashboard listings/orders;
- role CAMERA_SHOP.

Khi tắt:

- page và API bị chặn;
- role không được tự tạo;
- browse/pricing/navigation không hiển thị;
- sitemap/count/notification không đưa dữ liệu marketplace vào.

Không bật trước khi có thanh toán/payout, hoàn tiền, giao nhận, tranh chấp, điều
khoản và quy trình vận hành shop.

## 5. Social feed đang tắt

`SOCIAL_FEED_ENABLED=false` mặc định.

Schema/code có thể còn `Post`, `PostMedia`, `Like`, `Comment`, `Follow`. Khi
tắt, nút follow và API liên quan không hoạt động; dữ liệu cũ không đi vào UI/count.

Saved profile là tính năng riêng, không được vô tình tắt cùng follow.

## 6. Stripe billing đang tắt

`BILLING_ENABLED=false` mặc định vì điều kiện merchant tại Việt Nam. Code Stripe
được giữ sau flag:

- checkout/portal/cancel/resume/invoices;
- webhook Stripe;
- price/credential env;
- UI billing Stripe.

Không dùng Stripe code đang tồn tại như bằng chứng dịch vụ có thể thu tiền hợp pháp
tại Việt Nam.

## 7. Cấp gói miễn phí

`FREE_ROLE_GRANT_ENABLED` là policy độc lập. Khi bật, role mới có thể nhận gói miễn
phí thay vì bắt thanh toán. Tách flag này khỏi `BILLING_ENABLED` để khi bổ sung cổng
Việt Nam, việc Stripe tắt không vô tình tiếp tục cấp miễn phí.

Gói miễn phí tự gia hạn chỉ khi mọi cách thanh toán đều tắt. Bật MoMo, ZaloPay hoặc
chuyển khoản thì gói miễn phí chạy hết kỳ hiện tại rồi hết hạn, có nhắc trước 7 ngày
(quyết định 18/12/2026 — chi tiết ở `docs/FEATURES.md` §3).

## 8. Thanh toán Việt Nam đang tắt

Các flag độc lập:

- `MOMO_ENABLED`;
- `ZALOPAY_ENABLED`;
- `BANK_TRANSFER_ENABLED`.

Code gồm payment intent, API/webhook, trang admin đối soát, cron hết hạn/nhắc gia hạn
và field provider transaction. Mặc định không thu tiền. Bật bất kỳ flag nào ở trên
cũng làm gói miễn phí thôi tự gia hạn (mục 7).

Chỉ bật sau khi có merchant credential thật, kiểm tra chữ ký, đối soát, hoàn tiền,
support và test production có kiểm soát.

## 9. Kiểm duyệt tự động đang tắt

`CONTENT_MODERATION_ENABLED=false` mặc định. Hàng chờ người duyệt vẫn hoạt động.
Khi bật, máy quét chỉ đánh dấu/ưu tiên; con người quyết định. Cần consent/căn cứ rõ
trước khi gửi ảnh sang dịch vụ AI ngoài. Không gửi KYC.

## 10. Xác minh điện thoại

`PHONE_VERIFICATION_REQUIRED` điều khiển gate SMS trước khi đăng service request.
Twilio có chi phí; endpoint phải chống spam/SMS toll fraud. Dev bypass không hoạt
động ở production.

**Trạng thái production (25/09/2026):** `PHONE_VERIFICATION_REQUIRED=false` đã được
đặt tường minh trên Vercel Production vì Twilio chưa được cấu hình. Lưu ý: nếu biến
này **không được đặt**, code mặc định là `true` (`src/lib/env.ts`) — khách sẽ không
đăng được yêu cầu F Booking. Chỉ đổi sang `true` sau khi Twilio đã chạy thật.

## 10b. Giới hạn tần suất theo IP

Nhà mạng di động Việt Nam dùng CGNAT (rất nhiều thuê bao chung một IP), wifi sự kiện
và văn phòng cũng vậy. Vì thế giới hạn **theo IP** chỉ là trần chống tấn công hàng
loạt, đặt rộng; giới hạn **chặt** nằm theo tài khoản/email:

| Chức năng                  | Theo IP        | Theo tài khoản/email                                                           |
| -------------------------- | -------------- | ------------------------------------------------------------------------------ |
| Đăng nhập                  | 100 / 10 phút  | 8 lần sai / 10 phút mỗi cặp email và IP; 50 lần sai / giờ mỗi email từ mọi nơi |
| Đăng ký                    | 30 / 15 phút   | — (email phải duy nhất)                                                        |
| Quên mật khẩu              | 30 / giờ       | 3 email / giờ mỗi địa chỉ                                                      |
| Gửi lại email xác minh     | 30 / giờ       | 3 / giờ mỗi email                                                              |
| Bấm link xác minh          | 60 / 15 phút   | —                                                                              |
| Liên hệ                    | 20 / giờ       | —                                                                              |
| Xác nhận mật khẩu hiện tại | —              | 5 / 15 phút dùng chung cho đổi mật khẩu, đổi email và xoá tài khoản            |
| Cấp chữ ký tải tệp         | —              | 200 / 15 phút cho portfolio, 30 / 15 phút cho mục khác, mỗi tài khoản          |
| Gửi xác nhận danh sách chờ | 15 / giờ       | 3 / giờ mỗi địa chỉ email                                                      |
| API khách chưa đăng nhập   | 300 / phút     | 300 / phút mỗi tài khoản đã đăng nhập                                          |
| Tìm kiếm, Bản đồ F         | 200–300 / phút | —                                                                              |

Từ 16/11/2026, các giới hạn chống lạm dụng (đăng nhập, đăng ký, quên mật khẩu, gửi
lại/bấm link xác minh, liên hệ, gửi mã SMS, tạo thanh toán) đếm chung cho mọi máy chủ
qua Upstash Redis khi có `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN`
(`checkSharedRateLimit` trong `src/lib/rate-limit.ts`, một lệnh Redis mỗi lần kiểm
tra). Chưa đặt hai biến này, hoặc Upstash lỗi/chậm quá 0,8 giây, thì quay về đếm trong
bộ nhớ từng máy như trước, không chặn nhầm ai. Tìm kiếm, Bản đồ F và trần chung của
API vẫn đếm trong bộ nhớ từng máy: chúng được gọi rất thường xuyên, đưa qua Redis sẽ
tốn hạn mức mà không chống thêm được gì đáng kể.

## 10c. Thông báo cookie

Banner hỏi khách lần đầu vào trang (và hỏi lại khi `CURRENT_POLICY_VERSION`
đổi). Hai nhóm cookie, không tick sẵn, hai nút ngang hàng nhau:

| Nhóm      | Cookie                                                  | Khi nào có           |
| --------- | ------------------------------------------------------- | -------------------- |
| Cần thiết | phiên đăng nhập NextAuth, `locale`, `fg_cookie_consent` | Luôn (chỉ thông báo) |
| Thống kê  | `fg_pv` (chống đếm trùng lượt xem hồ sơ, 24 giờ)        | Chỉ khi khách đồng ý |

- Lựa chọn lưu trong cookie `fg_cookie_consent` 180 ngày
  (`src/lib/privacy/cookie-consent.ts`). Khách đã đăng nhập thì lựa chọn đó cũng là
  đồng ý mục đích `ANALYTICS`, ghi `ConsentRecord` (thời điểm, phiên bản chính
  sách, IP) — cùng một công tắc với "Phân tích hành vi sử dụng" ở
  `/dashboard/settings/data`, hai nơi luôn khớp nhau.
- Khách chưa đăng nhập: chỉ lưu trong trình duyệt, chưa có bằng chứng phía
  máy chủ (không có tài khoản để gắn). Nếu luật sư yêu cầu bằng chứng cho cả
  khách vãng lai thì cần một bảng mới.
- Từ chối thống kê: không đọc/ghi `fg_pv`, lượt xem chỉ chống trùng trong một
  phiên tab trên trình duyệt (sessionStorage). Máy chủ cũng giữ khoá HMAC tạm
  10 phút theo hồ sơ và nguồn gửi để hạn chế tăng lượt xem qua yêu cầu lặp.
- Thêm bất kỳ công cụ theo dõi nào (Google Analytics, pixel quảng cáo, Vercel
  Analytics dùng cookie) phải đặt sau nhóm Thống kê hoặc một nhóm mới có công
  tắc riêng, và cập nhật mục 11 "Cookie" ở `/privacy`.
- e2e: mọi trình duyệt test bắt đầu với banner đã trả lời
  (`e2e/helpers/cookie-consent.ts`), trừ `e2e/cookie-consent.spec.ts`.

## 11. Phần chưa xây hoặc chưa hoàn thiện vận hành

- giao file ảnh/video cuối cùng cho khách qua nền tảng;
- realtime WebSocket quy mô lớn;
- payout tự động cho shop;
- quy trình pháp lý đã được luật sư xác nhận hoàn toàn;
- một số cấu hình production như Sentry, uptime, email domain hoặc backup tuỳ trạng
  thái tài khoản thật.

Checklist thủ công là nguồn theo dõi các việc vận hành còn lại.

## 12. Quy tắc khi thêm tính năng

1. Xác định có thuộc MVP không.
2. Nếu chưa sẵn sàng, tạo flag server-side.
3. Chặn page, API, role, search/count, sitemap và notification.
4. Không quảng bá trong landing/metadata/email.
5. Viết điều kiện bật: pháp lý, credential, test và vận hành.
6. Cập nhật file này cùng `docs/FEATURES.md`.

## 13. Những điều không được suy ra

- Có model/table không có nghĩa tính năng đang bật.
- Có nút ẩn không có nghĩa API đã an toàn.
- Code build được không có nghĩa quy trình kinh doanh đã sẵn sàng.
- Sandbox thành công không chứng minh production/merchant hợp lệ.
- Feature flag tắt không tự động xử lý dữ liệu cũ nếu query không lọc.

Xem `docs/ops/Fgrapher-checklist-viec-thu-cong.xlsx` để theo dõi việc ngoài code.
