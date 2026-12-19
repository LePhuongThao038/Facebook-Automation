# Tình trạng FB Desk 3.8.8 / Post Research — 19/12/2026

Bàn giao cho agent ở máy khác. Nhánh: `release/3.8.7` (PR #1). Commit mới nhất khi viết: `4649d9e`.
"Post Research" = thư mục `post-research/` bên trong FB Desk (không dùng extension Post Research riêng nữa).

## Quy tắc làm việc
- Cập nhật tại chỗ, không "Load unpacked" thư mục mới (đổi ID extension). Chỉ tăng version khi người dùng xác nhận.
- Không đăng nhập nick phụ trên Chrome thường (khác proxy → checkpoint). Thử trên profile GPM.
- Không gửi thông báo tới điện thoại; mọi thứ báo trong chat.
- Tệp chứa bí mật (proxy/cookie GPM, `client_secret*.json`) không bao giờ đưa lên đâu.

## Đã xong (đã push, CHƯA chạy trọn trên Facebook trừ khi ghi khác)
| Phần | Trạng thái |
|---|---|
| Ảnh nét: lấy ảnh từ trang ảnh riêng `/photo/?fbid=` thay ảnh thu nhỏ (`scan.js` mode `photo-image`, `app.js` nhánh album) | Đo trên bài thật: 443×590 → 1536×2048. Chưa chạy trọn một lượt quét. |
| Nhớ bài đã lấy theo từng trang (`researchTaken` trong storage; nút "Quên bài đã lấy") | Chưa thử thật |
| Nút "Chép bài (N ảnh)" mỗi bài | Chưa thử thật |
| Story: nút lấy cả tin 24 giờ (vòng tin ảnh đại diện, nhãn "…, xem tin") + Tin nổi bật | Nhận diện đã thử trên trang thật (1 tin 24h + 2 nổi bật). Chưa đăng thử. |
| Ô tích Bài viết / Story cạnh "Quét link"; "Đưa vào bản nháp FB Desk" đưa cả bài lẫn story (story vào tab Story) | Chưa thử thật |
| FB Desk › Xếp lịch đăng: tích Bài viết (đồng hồ) / Story (số phút riêng, mặc định 30) | Chưa thử thật |
| Hub giai đoạn 1 (chỉ theo dõi): `hub/`, `hub-report.js`, `Start-Hub.cmd`, thiết kế `docs/THIET-KE-GIAI-DOAN-1-HUB.md` | Test `tests/hub.mjs` qua. Chưa thử trên GPM (định thử ở profile "Nhàn 1"). |

Test qua: `fixes-387`, `publish-status`, `autosave`, `hub` (chạy `node --no-warnings tests/<tên>.mjs`).
`post-flow-387` và `ops-387` vốn đã lỗi từ trước, không do các thay đổi này.

## ĐANG DỞ: xóa watermark của shop (của chính shop người dùng)
**Bản hiện tại (`post-research/watermark.js`) KHÔNG dùng được cho shop này.** Nó chỉ xóa một vùng cố định khoanh tay,
trong khi watermark của shop **không bao giờ cố định vị trí hay kiểu dáng** (chữ dọc cạnh món đồ, nhiều chỗ/ảnh, cỡ khác nhau).
Người dùng đã thử, ảnh vẫn còn watermark. Không làm tiếp theo hướng vùng cố định, cũng không làm hướng tô tay (quá thủ công).

Yêu cầu của người dùng: **bộ lọc tự động, miễn phí, nhanh, không cài gì trên máy** (đổi máy vẫn chạy).

Hướng đã đề xuất, chờ người dùng đồng ý:
1. Chạy AI **trong extension** bằng ONNX Runtime Web (WebGPU nếu có, không thì WASM).
2. Dò chữ: PaddleOCR det (~3 MB, mọi hướng) + rec (~10 MB) → chỉ giữ chữ **khớp tên shop cũ** (so mờ),
   để không xóa chữ in trên quần áo/mác.
3. Xóa: LaMa ONNX (~200 MB) chỉ trên mảnh cắt quanh chữ, ghép lại vào ảnh gốc đủ phân giải.
4. Đóng logo mới ở góc (giữ phần logo mới đã có).
5. Mô hình tải lần đầu từ Hugging Face, giữ trong IndexedDB/Cache. Mỗi profile GPM tải riêng.
6. Gắn vào `picPost()` trong `app.js` (đã là điểm xử lý ảnh cho Docs/Word/Chép bài/Đưa vào FB Desk).

Trước khi làm cần từ người dùng: **tên shop cũ** đúng như chữ watermark và **1–2 ảnh gốc** có watermark
(lưu từ trang ảnh, không phải ảnh chụp màn hình). Đo tỉ lệ sót và tốc độ trên ảnh thật trước khi bàn giao.

## Ý tưởng khác chưa làm
- Post Research chế độ "Chỉ bài mới từ lần trước" theo ngày đăng gốc + lọc trùng theo dòng "Mã nguồn" trong Docs đích
  (phần nhớ bài đã lấy theo trang đã có; phần theo ngày và theo Docs chưa).
- Mô tả trong mục Watermark vẫn ghi "xử lý lúc tạo Google Docs / Word". Thực ra mọi đường xuất đều đi qua.
- Post Research chưa đăng nhập Google được (không có OAuth client_id cho extension) → dùng Word / Chép bài / Đưa vào FB Desk.
