# FB Desk 3.8.8: Post Research trên Page/fanpage chỉ cào 1 ảnh, caption "This photo is from a post"

Ngày 15/12/2026 · manifest 3.8.8 · Post Research 0.2.26.10 · cập nhật tại chỗ. Cần **Tải lại** extension trong `chrome://extensions`.

Lỗi chỉ gặp khi quét **Page/fanpage**. Với profile cá nhân, Post Research vẫn lấy đủ ảnh và caption.

| # | Lỗi | Nguyên nhân | Sửa |
|---|---|---|---|
| 1 | Bài nhiều ảnh của Page chỉ ra 1 ảnh (nguyên nhân gốc) | Ở dòng thời gian của Page, link thời gian của bài chỉ là `#?` cho tới khi được rê chuột. Facebook điền link `/posts/` sau một nhịp. `scan.js` có rê chuột nhưng đọc link ngay, nên lấy link ảnh đầu `/photo/?fbid=` làm link bài. Khi link `/posts/` xuất hiện sau đó, bài vẫn giữ link ảnh (bị chặn ở bước chống trùng). Profile cá nhân có sẵn link `/posts/` nên không bị. | `scan.js`: bài có link thời gian `#?` mà chưa có link `/posts/` được hoãn lại. Sau khi rê chuột, chờ 0,7 giây rồi đọc lại link. Chỉ khi vẫn không có link bài mới dùng link ảnh. |
| 2 | Bài không caption bị ghi "This photo is from a post" | Đi kèm lỗi 1. Khi mở link ảnh, `photoParentPost` chỉ khớp "nằm trong" và "is in a post" nên không tìm được bài gốc. Chữ thông báo của trang ảnh bị đọc thành caption. | `recovery.js`: nhận thêm "thuộc", "is from / part of a post" và các nút "View (original) post", "See post". Đây là đường dự phòng khi lỗi 1 vẫn xảy ra. `caption.js`: thêm `researchCaption.isNotice`, và `choose()` bỏ qua chữ thông báo của trang ảnh. `scan.js`: `photoCaption` bỏ qua thông báo và các nút "View post / See post". |

**Video:** bài video của Page giờ cũng lấy link `/posts/`, giống profile cá nhân. Link video riêng (`/videos/…`) vẫn được lấy từ trình phát khi đọc bài (`videoLinks`) cho Media Bridge. `isNotice` chỉ nhận đúng câu "Ảnh này … một bài viết" và "This photo is … a post", nên caption video như "Video về bài viết…" không bị bỏ.

**Test:**
- `tests/page-timeline-388.mjs` (mới, chạy bằng Chrome headless, không cần Playwright): **PASS**. Bản cũ ra `/photo/?fbid=111` cho bài album của Page. Bản mới ra `/posts/` cho bài album và bài video của Page, bài profile cá nhân giữ nguyên.
- `tests/research-profile-0226.mjs` có thêm mục 4 (các kiểu chữ thông báo). Test này cần Playwright, máy này chưa có nên chưa chạy được.
- `start-video`, `fixes-387`, `caption-state`: PASS.
- **Chưa kiểm tra trên Facebook thật.**

**Lưu ý:** Các bài Page đã cào lỗi trước đây cần quét lại.

## Tin nổi bật → tab Docs riêng → FB Desk đăng Story

Trước đây Post Research chỉ lưu ảnh bìa của "Tin nổi bật", không có video và không có JSON. Media Bridge cũng không dựng được video Tin nổi bật, vì video này không có link `/videos/` công khai.

Đã soi trang thật ngày 15/12 (`/stories/<mã mục>/?source=profile_highlight`):
- Phải bấm "Nhấp để xem tin" thì media mới tải.
- Video là link MP4 thật trên `*.fbcdn.net` (không phải `blob:`), tải được không cần cookie, có cả tiếng.
- Link có chữ ký **hết hạn sau khoảng 1–2 ngày** (tham số `oe`).
- Số tin trong mục lấy từ nhãn "Thẻ tin i/n", chuyển tin bằng nút "Tin tiếp theo".

| Phần | Sửa |
|---|---|
| Post Research · `character.js` | Khi đọc trang cá nhân, lấy thêm link từng mục Tin nổi bật (`highlights`). |
| Post Research · `highlights.js` (mới) | Khi bấm Tạo Google Docs, Post Research mở từng mục (tối đa 20 mục, 50 tin mỗi mục), đọc từng tin (video hoặc ảnh), tải tệp ngay lúc quét rồi lưu vào thư mục Drive đích (chia sẻ "ai có link đều xem được"). Sau đó ghi **tab Docs riêng "Tin nổi bật"**, mỗi tin một dòng JSON: `{"schema":"desk.story/1","kind":"video","url":"https://drive.google.com/file/d/…/view","highlight":"…","card":"1/3","source":"https://www.facebook.com/stories/…/"}`. Nếu Docs API không tạo được tab, JSON được ghi vào một tài liệu riêng "Tin nổi bật – <tên>" cùng thư mục. Lỗi ở phần này không làm hỏng tài liệu bài viết. |
| FB Desk · `story-model.js`, `story-ui.js`, `dashboard.html` | Ô link của tab **ĐĂNG STORY** nhận thêm dòng JSON `desk.story/1` (mỗi dòng một tin). Tin được tạo từ tệp trên Drive (dùng đường tải Drive sẵn có trong `media.js`). Khi bấm Thêm, FB Desk xin quyền đọc Google Drive. Chặn JSON sai schema và link không phải Drive. |

**Đã kiểm tra:** Chạy `readStoryCard` trên trang Tin nổi bật thật: đọc đúng "1/1", tìm ra video, tạm dừng, tải được tệp (1,49 MB, `video/mp4`). Phần đọc JSON của FB Desk nhận dòng hợp lệ và chặn 3 dòng sai.

**Chưa kiểm tra (cần chạy thật):**
- Tải lên Drive và tạo tab "Tin nổi bật" bằng Docs API (`addDocumentTab`). Nếu không tạo được tab, JSON chuyển sang tài liệu riêng.
- Mục có nhiều tin và tin dạng ảnh: trang dùng để soi chỉ có 1 tin video.
- FB Desk đăng một Story từ tệp Drive. Codec của video Tin nổi bật chưa xác nhận là H.264. Nếu Facebook từ chối, cần cho video qua Media Bridge để chuyển mã.

## Đăng Story từ link Docs · bỏ đồng hồ hẹn giờ

- ĐĂNG STORY có thêm ô link Google Docs và nút **↓ Lấy tin từ Docs**. Nút này đọc Docs bằng phiên Google của Chrome Profile, lấy mọi dòng `desk.story/1` rồi thêm thành tin. Docs có nhiều tab thì dùng link có `tab=…`.
- Bỏ đồng hồ xoay ở phần Sắp lịch, thay bằng ô nhập: Giờ bắt đầu (để trống hoặc giờ đã qua = đăng ngay), Mỗi bài cách (phút), Lệch ngẫu nhiên (giây). v2.js không phải sửa.
- `tests/dial-387.mjs` viết cho đồng hồ cũ nên không còn đúng.
