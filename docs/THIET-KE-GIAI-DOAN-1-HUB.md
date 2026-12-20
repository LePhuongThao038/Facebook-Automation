# Thiết kế giai đoạn 1 — FB Desk Hub (chỉ quan sát)

Ngày viết: 16/12/2026 · Áp dụng cho FB Desk 3.8.8 · Trạng thái: bản nháp, chờ duyệt

## 1. Mục tiêu

Có **một màn hình duy nhất** xem được mọi nick đang chạy FB Desk (GPM và Chrome), mà **không thay đổi cách đăng bài**.

Giai đoạn 1 xong khi trả lời được ngay, không phải mở từng profile:

- Nick nào đang mở, nick nào mất liên lạc.
- Mỗi nick đang chạy FB Desk bản nào, có bản nào bị cũ.
- Bot của mỗi nick đang bật hay tắt. Lượt đăng kế tiếp lúc mấy giờ.
- Hôm nay mỗi nick đã đăng được bao nhiêu bài, bao nhiêu bài lỗi, bao nhiêu bài "Cần xác nhận".
- Lỗi gần nhất là gì, thuộc loại nào: checkpoint, Facebook đổi giao diện, mạng, media…

Giai đoạn 1 cũng ghi lại **số liệu gốc của bản cũ**: tỉ lệ thành công, tỉ lệ cần xác nhận, loại lỗi hay gặp, thời gian một lượt đăng. Các giai đoạn sau phải so với chính số liệu này để chứng minh không kém hơn.

## 2. Ngoài phạm vi (không làm ở giai đoạn 1)

- Không ra lệnh cho extension: không đăng, không hủy, không bật hay tắt bot từ Hub.
- Không mở hay đóng profile GPM.
- Không chuyển dữ liệu khỏi extension. Dàn bài, hàng chờ và lịch vẫn nằm trong từng profile như hiện tại.
- Không đụng tới `facebook-bot.js`, `runner.js`, hay cách giãn cách và chọn giờ đăng.

## 3. Nguyên tắc an toàn

1. **Hub hỏng thì đăng bài vẫn chạy bình thường.**
   - Extension gửi báo cáo kiểu "gửi rồi quên", chờ tối đa 2 giây và nuốt mọi lỗi.
   - Không bước đăng bài nào phải chờ Hub.
2. **Tắt được hoàn toàn.** FB Desk có thêm một công tắc "Gửi trạng thái về Hub". Tắt công tắc này thì extension giống hệt 3.8.8.
3. **Chỉ chạy trên máy này.**
   - Hub chỉ nghe ở `127.0.0.1` và chỉ nhận request có `Origin` là `chrome-extension://…`.
   - Không gửi gì ra Internet.
4. **Không gửi dữ liệu nhạy cảm.**
   - Không gửi cookie, token, API key, proxy.
   - Nội dung bài chỉ gửi tiêu đề, tối đa 80 ký tự. Caption và media không gửi.

## 4. Kiến trúc

```
 Profile GPM "Nhàn 1"      Profile GPM "…"       Chrome "Việt"
 ┌──────────────┐          ┌──────────────┐      ┌──────────────┐
 │ FB Desk 3.8.x│          │ FB Desk 3.8.x│      │ FB Desk 3.8.x│
 │ + hub-report │          │ + hub-report │      │ + hub-report │
 └──────┬───────┘          └──────┬───────┘      └──────┬───────┘
        │ POST /v1/report (JSON, mỗi lần đổi + mỗi phút) │
        └──────────────────┬──────┴────────────────────┘
                           ▼
              ┌────────────────────────────┐
              │ FB Desk Hub (Node, máy này) │
              │ 127.0.0.1:47840             │
              │  • nhận báo cáo             │
              │  • SQLite: hub.db           │
              │  • phân loại lỗi            │
              │  • trang dashboard tổng     │
              └────────────────────────────┘
                           ▲
                 trình duyệt / cửa sổ app
                 http://127.0.0.1:47840/
```

### 4.1 Phía extension: module mới `hub-report.js`

Module này nằm trong service worker (`background.js` import thêm). Nó chỉ đọc dữ liệu, không ghi gì vào `deskV2`.

**Khi nào gửi:**

- Khi `deskV2`, `deskLinkedActor`, `deskRestrictionHistory` hoặc `deskAutosaveStatus` đổi. Gom trong 5 giây để không gửi dồn dập.
- Nhịp đều mỗi 1 phút, gắn vào alarm `desk-reminders` sẵn có, để Hub biết profile còn sống.

**Nhận diện profile:**

- `installId`: chuỗi ngẫu nhiên tạo một lần, lưu trong `chrome.storage.local`. Đây là khóa chính, vì extension không biết tên profile GPM.
- `extensionId` (ví dụ `hlhoaopf…` là bản GPM) và `version` lấy từ manifest.
- Nick đã liên kết: tên và UID, lấy từ `deskLinkedActor`.
- Người dùng có thể đặt tên hiển thị cho profile ngay trên Hub, ví dụ "GPM Nhàn 1".

**Nội dung báo cáo** (`schema: "desk.hub.report/1"`):

| Nhóm | Trường |
|---|---|
| Danh tính | `installId`, `extensionId`, `version`, `postResearchVersion`, `actor {name, uid}`, `sentAt` |
| Bot | `enabled`, `nextDueAt`, `runningJobId` |
| Bài | số bài theo trạng thái (draft, scheduled, queued, success, failed, partial, unknown) |
| Lượt chạy | danh sách gọn của các lượt đổi trong 7 ngày: `id, postId, title(80), kind (post/story/backdate), state, dueAt, startedAt, finishedAt, url, error(300)` |
| Story | số tin theo trạng thái |
| Hạn chế | các mục mới trong `deskRestrictionHistory` (checkpoint, bị chặn) |
| Tự lưu | `deskAutosaveStatus`, `deskLinksStatus` (thành công hay lỗi, đường dẫn file) |

Hàm dựng báo cáo `buildReport(state)` là **hàm thuần**, không gọi Chrome, để kiểm thử bằng Node như các file `*-model.js` hiện có.

### 4.2 Phía Hub: `hub/` (thư mục mới, cùng repo)

- **Chạy:** Node 24, đã có trên máy. Dùng `node:http` và `node:sqlite` có sẵn, không cài thêm thư viện. Khởi động bằng `Start-Hub.cmd`.
- **Lưu trữ** `hub.db` (đặt trong `%LOCALAPPDATA%\FacebookDesk\Hub\`):
  - `profiles(installId, extensionId, label, actorName, actorUid, version, firstSeen, lastSeen)`
  - `reports(installId, receivedAt, json)`: giữ 14 ngày để dò lỗi.
  - `jobs(installId, jobId, kind, title, state, dueAt, startedAt, finishedAt, url, error, errorClass, updatedAt)`: mỗi lượt một dòng, cập nhật khi đổi trạng thái.
  - `job_events(installId, jobId, from, to, at)`: lịch sử chuyển trạng thái. Đây là nguồn của số liệu gốc.
- **API:**
  - `POST /v1/report`: kiểm tra Origin, schema và kích thước (tối đa 512 KB), rồi ghi vào DB.
  - `GET /v1/overview`, `GET /v1/profile/:id`, `GET /v1/metrics?from&to`: phục vụ dashboard.
  - `PUT /v1/profile/:id/label`: đặt tên hiển thị.

### 4.3 Dashboard tổng (bố cục đã được người dùng duyệt 16/12/2026)

Nguyên tắc: backend phức tạp mấy cũng được, nhưng màn hình phải dễ dùng và không ngợp. Màn hình chính chỉ trả lời: các nick có ổn không, nick nào cần mình làm gì.

- **Thanh trên:** tên app, số nick, một nút duy nhất "Dừng tất cả". Ở giai đoạn 1 nút này chưa có tác dụng, chỉ giữ chỗ.
- **Dải cảnh báo vàng:** chỉ hiện khi có việc cần người dùng, ghi tên nick và lý do, ví dụ "Nhàn 2 bị checkpoint · Diễm có 1 bài cần xác nhận". Không có việc thì ẩn.
- **Danh sách nick, mỗi nick một dòng:**
  - chấm trạng thái: xanh là ổn, vàng là cần xem, đỏ là bị chặn hoặc checkpoint, xám là profile đóng;
  - tên nick và tên profile;
  - lượt kế tiếp, hoặc "Hết bài", "Đã tự dừng";
  - một nhãn trạng thái: Đang chạy, Checkpoint, Cần xác nhận N, Rảnh, Profile đóng.

  Không có cột số liệu.
- **Bấm vào dòng** để mở chi tiết ngay dưới dòng đó: chuyện gì đã xảy ra, việc cần làm, số bài và story hôm nay, phiên bản FB Desk.
- **Chân trang:** một dòng tổng hôm nay ("21 bài · 6 story · 1 lỗi") và liên kết "Số liệu". Trang số liệu, lịch sử và cảnh báo cũ là trang phụ, chỉ mở khi cần.

Các nút điều khiển từng nick (Tiếp tục, đẩy dàn bài, mở profile) thuộc giai đoạn sau và sẽ nằm trong phần chi tiết, không thêm vào màn hình chính.

Lúc đầu Hub mở trong trình duyệt. Muốn có cửa sổ riêng thì `Start-Hub.cmd` mở Edge ở chế độ app (`msedge --app=http://127.0.0.1:47840`).

### 4.4 Phân loại lỗi (bước đầu của "tự scan chỗ mắc")

Các quy tắc khớp chữ trên `error` và `state` của lượt chạy, đặt trong `hub/error-classes.js` (hàm thuần, có test):

| Loại | Dấu hiệu |
|---|---|
| `checkpoint` | mục mới trong lịch sử hạn chế; chữ "checkpoint", "tạm khóa", "xác minh" |
| `ui-changed` | "không thấy nút", "không tìm thấy", "selector" |
| `media` | tải hoặc đưa media lỗi, quá dung lượng, video không hợp lệ |
| `network` | timeout, HTTP lỗi, mất mạng |
| `backdate` | lượt `partial` của bước đổi ngày |
| `needs-check` | `unknown` / "Cần xác nhận" |
| `other` | còn lại. Hub hiện nguyên văn để bổ sung quy tắc |

Lỗi `other` xuất hiện nhiều là tín hiệu để thêm quy tắc mới. Bảng quy tắc lớn dần theo dữ liệu thật.

## 5. Thay đổi trong FB Desk

| File | Thay đổi |
|---|---|
| `hub-report.js` (mới) | `buildReport` (thuần) và `sendReport` (fetch, giới hạn 2 giây, nuốt lỗi) |
| `background.js` | import và gọi `sendReport` khi storage đổi và trong alarm `desk-reminders`. Khoảng 5 dòng. |
| `manifest.json` | thêm `http://127.0.0.1:47840/*` vào `host_permissions` |
| `dashboard.html` / `v2.js` | công tắc "Gửi trạng thái về Hub" (mặc định bật) và dòng "Hub: đã kết nối / không thấy Hub" |
| `tests/hub-report.mjs` (mới) | kiểm thử `buildReport` trên dữ liệu `deskV2` mẫu |

Thêm host permission có thể khiến Chrome hỏi lại quyền khi cập nhật. Cách cập nhật vẫn theo `Update-InPlace.ps1`, không Load unpacked thư mục mới, để giữ nguyên ID extension.

## 6. Kiểm tra và tiêu chí nghiệm thu

**Kiểm thử tự động:**

- `buildReport` với các bộ dữ liệu: rỗng, nhiều bài, có story, có đổi ngày, có checkpoint.
- Hub ingest:
  - sai Origin hoặc báo cáo quá lớn thì bị từ chối;
  - báo cáo lặp lại không tạo dòng trùng;
  - đổi trạng thái thì sinh `job_events`.
- `error-classes` với các thông báo lỗi lấy từ dữ liệu thật.
- Toàn bộ test cũ trong `tests/` vẫn chạy như trước. Test lỗi thời như `dial-387.mjs` được đánh dấu bỏ qua kèm lý do.

**Chạy thật 3 ngày** trên ít nhất 2 profile GPM và Chrome "Việt". Nghiệm thu khi đạt cả 6 điều kiện:

1. **Không ảnh hưởng đăng bài:** tỉ lệ thành công và cần xác nhận không kém 3 ngày trước đó (so bằng CSV tự lưu).
2. Mọi profile đang mở đều hiện trên Hub. Đóng profile thì Hub báo mất liên lạc trong vòng 3–15 phút.
3. Profile chạy bản cũ được tô đỏ.
4. Tắt Hub giữa chừng: các profile vẫn đăng đúng lịch, không có lỗi mới trong FB Desk.
5. Số bài đã đăng trên Hub khớp với file "Link bài đã đăng" của từng nick.
6. Có bảng số liệu gốc 3 ngày để dùng cho giai đoạn 2.

## 7. Thứ tự làm

1. `buildReport`, `error-classes` và test của chúng. Chưa đụng extension đang chạy.
2. Hub: nhận báo cáo, DB, API, kèm test.
3. Dashboard Hub (4 trang).
4. Gắn `hub-report.js` vào FB Desk, thêm công tắc, cập nhật bằng `Update-InPlace.ps1` trên **một** profile GPM phụ.
5. Mở rộng ra các profile còn lại, chạy 3 ngày, đối chiếu nghiệm thu.

Mỗi bước dừng lại cho người dùng duyệt trước khi sang bước sau.

## 8. Câu hỏi cần chốt

1. **Tên profile:** đặt tay trên Hub, hay lấy tự động từ GPM bằng cách so nick đã liên kết với danh sách profile qua API GPM (cổng 9495)? Tự động thì tiện, nhưng phải gọi API GPM.
2. **Hub tự chạy khi bật máy**, hay chỉ chạy khi bấm `Start-Hub.cmd`?
3. **Giữ dữ liệu bao lâu:** đề xuất 14 ngày cho báo cáo thô, 180 ngày cho lượt chạy và số liệu.
4. **Một máy hay nhiều máy:** giai đoạn 1 chỉ thiết kế cho một máy. Nếu các nick chạy trên nhiều máy thì phải tính lại phần kết nối.
