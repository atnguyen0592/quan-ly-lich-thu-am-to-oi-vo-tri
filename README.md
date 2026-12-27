# Lịch thu âm – Tổ Đội Vô Tri

- `index.html`: trang cho DVLT, không cần đăng nhập.
- `admin.html`: trang quản lý, đăng nhập bằng mã 6 số gửi về Gmail.
- `apps-script/`: máy chủ, chạy trên Google Apps Script bằng tài khoản Gmail của chủ kênh.

Dữ liệu nằm trong Google Sheet, file sub và file thu nằm trong Google Drive, bản sao lưu JSON nằm trên GitHub.

## 1. Cài máy chủ (Gmail)

1. Đăng nhập Gmail muốn dùng để lưu dữ liệu, mở https://script.google.com → **Dự án mới**.
2. Xóa hết nội dung `Code.gs` có sẵn, dán nội dung file `apps-script/Code.gs`.
3. **Cài đặt dự án** (bánh răng) → bật **Hiển thị tệp kê khai "appsscript.json"**. Quay lại trình chỉnh sửa, mở `appsscript.json`, dán nội dung file `apps-script/appsscript.json`. Lưu.
4. Chọn hàm `caiDat` → **Chạy** → cấp quyền. Google sẽ báo "ứng dụng chưa được xác minh" vì đây là mã của riêng bạn: chọn **Nâng cao** → **Đi tới…** → **Cho phép**.
5. **Triển khai** → **Tùy chọn triển khai mới** → loại **Ứng dụng web**. Thực thi dưới dạng: **Tôi**. Người có quyền truy cập: **Bất kỳ ai**. Bấm **Triển khai**.
6. Chép URL kết thúc bằng `/exec`, dán vào `API_URL` trong `config.js`.

Khi sửa `Code.gs` về sau: **Triển khai → Quản lý các tùy chọn triển khai → Sửa → Phiên bản mới**, URL sẽ giữ nguyên.

## 2. Đưa web lên GitHub Pages

Trong repo: **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.
GitHub miễn phí chỉ cho dùng Pages với repo công khai.

## 3. Sao lưu GitHub

1. Tạo một repo **riêng tư** khác, ví dụ `lich-thu-am-du-lieu` (tích "Add a README"). Không dùng repo web công khai, vì bản sao lưu có link file thu.
2. Vào https://github.com/settings/personal-access-tokens/new, chọn **Only select repositories** → repo vừa tạo, quyền **Contents: Read and write**.
3. Trong Apps Script: **Cài đặt dự án → Thuộc tính tập lệnh**, thêm `GITHUB_REPO` (dạng `ten-github/lich-thu-am-du-lieu`) và `GITHUB_TOKEN`.

Hệ thống tự sao lưu mỗi giờ khi có thay đổi. Token chỉ nằm trong Apps Script, không bao giờ ghi vào repo.

## Cần biết

- Thêm admin: sửa thuộc tính `ADMIN_EMAILS`, cách nhau bằng dấu phẩy.
- Không nhận được mã: chạy hàm `taoMaDangNhap` trong Apps Script rồi xem Nhật ký thực thi.
- Vì không cần đăng nhập, ai có link trang cũng nộp file được. Giới hạn: 500 MB mỗi file, 3 GB và 300 link mỗi ngày (sửa ở `GIOI_HAN` trong `Code.gs`). File nộp sau không ghi đè file trước.
- Trang DVLT chỉ hiện tên file thu, chỉ admin mở được link.
- Có thể sửa trực tiếp trong Google Sheet, nhưng đừng đổi các cột `id`, `lichId`, `phanCongId`.

## Chạy thử trên máy

`node dev/server.js` rồi mở http://localhost:8080. Kiểm thử: `node dev/test.js` (cần Playwright).
