Thư mục AI chạy trên máy cho tính năng tự xóa watermark shop (brand-wm.js, bw-worker.js).
- ort.webgpu.min.js, ort-wasm-simd-threaded.asyncify.*: ONNX Runtime Web 1.31.1 (MIT, Microsoft), bản WebGPU, tự lùi về CPU khi máy không có WebGPU.
- ch_PP-OCRv4_det_infer.onnx, ch_PP-OCRv4_rec_infer.onnx, ocr-keys.txt: PP-OCRv4 (Apache-2.0, PaddleOCR), bản ONNX lấy từ RapidOCR.
- Mô hình LaMa (lama_fp32.onnx, ~208 MB, Apache-2.0) KHÔNG nằm ở đây: tải lần đầu từ huggingface.co/Carve/LaMa-ONNX và lưu trong bộ nhớ đệm của extension.
