# Các bên ngoài Fgrapher nhận dữ liệu của người dùng

Viết ngày 19/12/2026 cho việc 45 trong danh sách việc thủ công, để mang
đi hỏi luật sư cùng đợt việc 12. Tài liệu này chỉ liệt kê những gì code
đang làm. Nó không kết luận việc này có hợp pháp hay không.

Nguồn: `src/lib/content-security-policy.ts` là danh sách địa chỉ mà trình
duyệt được phép gọi; ngoài địa chỉ đó trình duyệt bị chặn. `vercel.json`,
`src/lib/env.ts` và các tệp trong `src/services/` cho biết phía máy chủ gọi
những đâu.

## 1. Trình duyệt của khách gọi thẳng tới

Các bên này nhận địa chỉ IP và thông tin trình duyệt của người đang xem
trang. Fgrapher không gửi kèm tên, email hay tài khoản.

| Bên                                                                                                        | Lúc nào                                                      | Ghi chú                                                                                                   |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Cloudinary (`res.cloudinary.com`)                                                                          | Xem ảnh, video portfolio; tải ảnh lên                        | Kho ảnh của Fgrapher. Ảnh giấy tờ tùy thân cũng nằm ở đây, trong thư mục không công khai                  |
| YouTube (`youtube-nocookie.com`, `i.ytimg.com`)                                                            | Mở hồ sơ có video YouTube liên kết; bấm xem video            | Chế độ không cookie: YouTube không đặt cookie cho tới khi khách bấm phát                                  |
| Vimeo (`player.vimeo.com`, `i.vimeocdn.com`)                                                               | Mở hồ sơ có video Vimeo liên kết; bấm xem video              | Trình phát mở ở chế độ không theo dõi                                                                     |
| Bản đồ: OpenFreeMap (`tiles.openfreemap.org`), hoặc MapTiler (`api.maptiler.com`) nếu có đặt khóa MapTiler | Xem Bản đồ F, bản đồ khu vực trên hồ sơ, bản đồ điểm chụp    | Nhận vùng bản đồ đang xem (có thể suy ra khu vực người xem quan tâm)                                      |
| Google (`lh3.googleusercontent.com`)                                                                       | Hiện ảnh đại diện của tài khoản đăng nhập bằng Google        | Chỉ ảnh đại diện                                                                                          |
| Unsplash (`images.unsplash.com`)                                                                           | Có trong danh sách được phép (ảnh minh họa, ảnh dữ liệu mẫu) | Ảnh minh họa trang chủ giờ nằm trên chính Fgrapher; lập trình viên có thể gỡ địa chỉ này nếu luật sư muốn |
| Sentry (`*.ingest.sentry.io`)                                                                              | Khi trang gặp lỗi                                            | Báo lỗi kỹ thuật, có thể kèm địa chỉ trang và IP                                                          |

## 2. Máy chủ Fgrapher gửi tới

| Bên                    | Nhận gì                                                        | Đặt ở đâu                                 | Đang bật?                          |
| ---------------------- | -------------------------------------------------------------- | ----------------------------------------- | ---------------------------------- |
| Supabase (database)    | Toàn bộ dữ liệu tài khoản, lịch đặt, tin nhắn                  | Singapore (vùng `ap-southeast-1`)         | Có                                 |
| Vercel (máy chủ web)   | Mọi yêu cầu tới trang web, kể cả IP; nhật ký máy chủ           | Singapore (`sin1`) cho phần xử lý         | Có                                 |
| Cloudinary             | Ảnh và video người dùng tải lên, ảnh giấy tờ tùy thân          | Chưa kiểm tra (việc 24)                   | Có                                 |
| Resend (gửi email)     | Địa chỉ email và nội dung thư (xác minh, nhắc lịch, thông báo) | Chưa kiểm tra                             | Có                                 |
| Sentry (báo lỗi)       | Thông tin lỗi, có thể kèm mã tài khoản                         | Chưa kiểm tra                             | Có                                 |
| MapTiler (tìm địa chỉ) | Chữ địa chỉ người dùng gõ khi tìm vị trí                       | Chưa kiểm tra                             | Chỉ khi có khóa MapTiler           |
| Upstash Redis          | Địa chỉ IP, để đếm số lần thử đăng nhập và đăng ký             | Theo vùng chọn lúc tạo (khuyên Singapore) | Chỉ khi đặt biến Upstash (việc 17) |
| OpenAI                 | Ảnh tải lên, để kiểm duyệt tự động                             | Mỹ                                        | Tắt (việc 44)                      |
| Twilio                 | Số điện thoại, để gửi mã SMS                                   | Chưa kiểm tra                             | Tắt (việc 40)                      |
| MoMo, ZaloPay          | Thông tin thanh toán gói                                       | Việt Nam                                  | Tắt (việc 35, 36)                  |

"Chưa kiểm tra" nghĩa là code không cho biết dữ liệu đặt ở đâu. Chỉ xem
được trong trang quản lý của từng dịch vụ.

## Câu cần hỏi luật sư

1. Chính sách quyền riêng tư (`/privacy`) có phải nêu tên các bên trên,
   và việc dữ liệu được chuyển ra nước ngoài, không?
2. Với các bên ở bảng 1, trình duyệt của khách gọi thẳng tới họ. Fgrapher
   có phải xin đồng ý riêng không, hay chỉ cần nêu trong chính sách?
3. Ảnh giấy tờ tùy thân đang lưu ở Cloudinary, ở nước ngoài (việc 15). Có
   được phép không?

Nếu luật sư muốn bỏ bên nào, lập trình viên gỡ được từng bên mà phần còn
lại vẫn chạy. Hiện chưa có công tắc bật/tắt sẵn cho YouTube, Vimeo hay bản
đồ, nên mỗi lần gỡ là một lần sửa code nhỏ.
