# Vô hiệu hóa, khôi phục và xóa tài khoản

Quyết định của chủ dự án, 18/12/2026. Các mốc pháp lý (30 ngày, nội dung trang
`/privacy`) **chưa được luật sư xác nhận**.

## Hiểu nhanh

| Giai đoạn                       | Điều gì xảy ra                                                              | Ai làm                          |
| ------------------------------- | --------------------------------------------------------------------------- | ------------------------------- |
| Vô hiệu hóa                     | Khóa đăng nhập, ẩn hồ sơ/tin đăng/bài viết, hủy việc đang dở với người khác | Người dùng, hoặc admin          |
| Trong 30 ngày                   | Có thể khôi phục: mở khóa, hồ sơ hiện lại; việc đã hủy vẫn hủy              | Admin, ở `/admin/users/[id]`    |
| Sau 30 ngày                     | Ẩn danh hóa (xóa dữ liệu cá nhân), không khôi phục được nữa                 | Cron hằng ngày, tự động         |
| Bất kỳ lúc nào (có yêu cầu xóa) | Ẩn danh hóa ngay khi admin xử lý yêu cầu                                    | Admin, ở `/admin/data-requests` |

## Vô hiệu hóa

Hai đường vào: `DELETE /api/users/me` ("Vô hiệu hóa tài khoản", cần mật khẩu)
và hành động `delete` ở `PATCH /api/admin/users/[id]` (`softDeleteAdminUser`).
Cả hai gọi `windDownAccount()` (`services/account-closure.ts`) để hủy lịch đặt
sắp tới, yêu cầu F Booking, báo giá và đơn Chợ F còn mở — phía bên kia được báo
— rồi đặt `User.deletedAt`.

Không có cột nào khác bị sửa. Hồ sơ, tin đăng và bài viết biến khỏi trang công
khai vì mọi truy vấn công khai lọc theo `deletedAt` của chủ tài khoản
(`ACTIVE_ACCOUNT`, `PUBLIC_USER_FILTER`). Admin vô hiệu hóa lại một tài khoản
đã vô hiệu hóa không làm mốc 30 ngày bắt đầu lại.

## Khôi phục (trong 30 ngày)

Danh sách `/admin/users` → bộ lọc "Đã vô hiệu hóa" → trang chi tiết → "Khôi phục
tài khoản". `restoreClosedAccount()` (`services/closed-accounts.ts`):

- xóa `deletedAt` (có điều kiện: chỉ khi tài khoản vẫn đúng trạng thái vừa
  kiểm tra, nên không bao giờ đè lên một tài khoản vừa bị ẩn danh hóa);
- ghi `AdminAction` (`restore`) và `AuditLog` (`ACCOUNT_RESTORED`);
- gửi email "Tài khoản của bạn đã được khôi phục" qua outbox. Không có thông báo
  trong app: thêm loại `NotificationType` mới cần migration, và người dùng thấy
  ngay khi đăng nhập lại.

Hồ sơ, tin đăng, bài viết tự hiện lại đúng như trước (vô hiệu hóa không sửa
chúng). Lịch đặt, yêu cầu, báo giá, đơn hàng mà `windDownAccount()` đã hủy
**không** được mở lại — phía bên kia đã được báo và có thể đã chọn người khác.

Không khôi phục được khi:

- đã quá 30 ngày (kể cả khi cron chưa chạy tới — hai tập không bao giờ giao nhau);
- tài khoản đã bị ẩn danh hóa;
- tài khoản có yêu cầu xóa dữ liệu (`DataRequest` loại `DELETION`) đang mở. Người
  đã yêu cầu xóa không được "khôi phục" bằng một nút bấm: admin phải từ chối yêu
  cầu đó ở `/admin/data-requests` trước.

## Tự ẩn danh hóa sau 30 ngày

`CLOSED_ACCOUNT_RETENTION_DAYS = 30` trong `src/lib/account/closure.ts`.

Chạy trong cron hằng ngày `/api/cron/purge-kyc-documents` (03:00 UTC, có kiểm
tra `CRON_SECRET`), sau bước xóa ảnh giấy tờ. Không thêm cron mới vì gói Vercel
Hobby giới hạn và route này đã là "lượt dọn dữ liệu cá nhân theo thời hạn".

`eraseExpiredClosedAccounts()` lấy tối đa 20 tài khoản mỗi lượt, cũ nhất trước;
với mỗi tài khoản:

1. dùng `requestDeletion()` để lấy yêu cầu xóa đang mở của tài khoản, hoặc tạo
   một yêu cầu mới; đặt `PROCESSING` và ghi chú lý do tự động;
2. gọi `processDeletion(userId, requestId)` — đúng đường mà admin dùng khi xử lý
   yêu cầu xóa; hàm này đặt yêu cầu thành `COMPLETED`;
3. ghi `AuditLog` `ACCOUNT_AUTO_ERASED` (không có người thực hiện, `actorId` rỗng).

Một tài khoản lỗi không chặn các tài khoản khác; yêu cầu của nó ở lại
`PROCESSING` và được làm lại vào hôm sau.

Dấu hiệu "đã ẩn danh hóa" là email `deleted-<id>@fgrapher.invalid` mà
`processDeletion()` đặt vào. Không có cột riêng cho việc này.

## File Cloudinary

`processDeletion()` và việc xóa hồ sơ khi gỡ vai trò (`DELETE
/api/users/roles/[role]`) hoặc khi admin duyệt đổi vai trò
(`services/role-change-requests.ts`) không gọi Cloudinary trực tiếp. Chúng đưa
file của các dòng bị xóa vào bảng `pending_cloud_uploads`
(`services/media-cleanup.ts`), cùng transaction với việc xóa dòng. Cron
`/api/cron/purge-unused-uploads` (05:30 UTC) xóa file khi không còn dòng nào
trỏ tới, và giữ file trong hàng đợi tới khi Cloudinary xác nhận đã xóa — nên
Cloudinary gặp sự cố không làm việc xóa tài khoản thất bại.

Được xóa file: ảnh/video portfolio và ảnh trang phục (đều là `ProfileMedia`),
avatar, ảnh bìa, ảnh tham khảo của yêu cầu và lịch đặt, ảnh gửi trong tin nhắn,
ảnh bài viết cộng đồng, ảnh điểm chụp do người đó tải lên.

Không xóa:

- ảnh tin đăng Chợ F — tin đăng được giữ (xóa mềm) để đơn hàng đã mua vẫn hiện
  món hàng;
- ảnh giấy tờ tùy thân — có đường xóa riêng (`purgeKycDocumentsNow`, 90 ngày);
- file không nằm trong thư mục tải lên của chính người đó
  (`fgrapher/<mục đích>/<userId>/...`), ví dụ ảnh mẫu dùng chung hoặc ảnh mà
  người kia gửi trong cuộc trò chuyện.

Lưu ý: cron dọn file xử lý tối đa 100 file mỗi ngày, nên một tài khoản nhiều ảnh
có thể mất vài ngày mới xóa hết file.
