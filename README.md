# Facebook Desk K-Global

> ⚠️ **Cập nhật FB Desk: KHÔNG Load unpacked một thư mục mới.** Làm vậy Chrome tạo ID extension mới: hàng chờ và tiến độ trống, Media Bridge và bộ lưu CSV từ chối ID. Hãy chép đè vào **đúng thư mục Chrome đang nạp** bằng `Update-InPlace.ps1` (xem trước với `-Preview`, có sao lưu và tự phục hồi khi lỗi), rồi bấm ↻ trong `chrome://extensions`:
> ```
> powershell -ExecutionPolicy Bypass -File Update-InPlace.ps1 -Target "<thư mục Chrome đang nạp>" -Preview
> powershell -ExecutionPolicy Bypass -File Update-InPlace.ps1 -Target "<thư mục Chrome đang nạp>"
> ```
> Đường dẫn đang nạp xem ở `chrome://extensions` → Chi tiết → "Đã tải từ". Nếu Chrome đã tạo ID mới, chạy bộ cài chính để ghép ID đó với Media Bridge.



Extension Chrome (Manifest V3) dùng để quản lý nội dung từ Google Docs, xếp lịch và tự đăng bài lên trang cá nhân Facebook. Đi kèm có Media Bridge (Python + yt-dlp) để dựng MP4.

Phiên bản hiện tại: **3.8.8**. **Agent/đồng nghiệp: đọc [AGENTS.md](AGENTS.md) trước khi lấy hoặc đẩy mã.** Post Research 0.2.22 nằm trong `post-research/`. Hệ thống hoạt động thế nào, các lỗi đã gặp và cách vận hành: xem [docs/FLOW.md](docs/FLOW.md). Danh sách thay đổi: [CHANGELOG-3.8.7.md](CHANGELOG-3.8.7.md), [CHANGELOG-3.8.6.md](CHANGELOG-3.8.6.md).

## Cài đặt

1. Chạy **`Install-FB-Desk.cmd`** trong thư mục FB Desk. Nếu Chrome chưa nạp extension, bộ cài mở trang Tiện ích. Bật **Developer mode**, chọn **Load unpacked** và trỏ tới thư mục bộ cài, rồi quay lại cửa sổ cài đặt và nhấn Enter.
2. Bộ cài tự tìm ID trong các profile Chrome mặc định, đăng ký Media Bridge và bộ sửa cho người dùng Windows hiện tại. Nếu dùng thư mục dữ liệu Chrome tùy chỉnh, nhập ID extension khi được hỏi trong cùng lượt cài.
3. Trong FB Desk, bấm **Sửa Media Bridge** để kiểm tra kết nối hoặc mở lại bộ nối khi cần. Nếu Chrome hỏi, cho phép mở bộ sửa. Dùng video trên máy mới cần có Python 3. Bộ nối tự chuẩn bị các thư viện video khi khởi động lần đầu.
## Post Research trong FB Desk

Mở side panel FB Desk, chọn **Post Research**, quét link rồi chọn các bài cần đọc. Bấm **Đưa vào bản nháp FB Desk** để chuyển caption, ảnh nguồn, Media JSON và bình luận có cấp trả lời sang **Đăng bài theo kịch bản**. Bài được thêm dưới dạng bản nháp để duyệt. Có thể xuất Docs hoặc Word ngay trong Post Research.

Google Drive OAuth, nếu dùng, cần một Client ID đăng ký với ID hiện tại của FB Desk. Chạy `post-research/configure-drive.ps1 -FbDesk -ClientId <client-id>` để cấu hình trên manifest của FB Desk.

## Không có trong repo

Repo chỉ chứa mã nguồn. Các tệp dữ liệu và cấu hình riêng của máy đã được loại ra, xem `.gitignore`:

- `DANH-BA-TU-SHEET.json` (danh bạ nhân vật), `CROSS-COMMENT-FIXED-ROLES.json`, các nguồn comment chéo. Tính năng nhân vật và comment chéo cần bạn tự cung cấp các tệp này.
- `media-native-host.json`, `media-bridge-config.json`: tạo khi chạy `Install-Start-Video.ps1` trên máy đích.
- Các tệp `.exe` của native host: build lại từ `DeskNativeHost.cs` và `MediaNativeHost.cs`.

## Kiểm thử

```
node tests/post-flow-386.mjs
node --test tests/ai-provider.mjs tests/comment-review.mjs tests/autosave.mjs
```

`post-flow-386.mjs` chạy trên Chrome với hộp soạn Facebook mô phỏng, cần Playwright.
