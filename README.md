# Lớp Học Vui — Classroom Companion

Web app responsive để quản lý lớp Robotic và Coding. Laptop dùng cho việc quản lý/chấm điểm; điện thoại dùng để tạo lớp, thêm học sinh và nhập nhận xét nhanh. Có thể cài như PWA trên điện thoại.

## 1. Chức năng đã có

- Trang tổng quan hiển thị các lớp, loại lớp và số học sinh.
- Tạo lớp `Robotic` hoặc `Coding`; thiết lập ngày học buổi 1.
- Thêm, sửa, xóa học sinh; thêm ảnh chân dung sau. Ảnh được thu nhỏ và lưu riêng trong IndexedDB trên thiết bị.
- Đánh giá theo từng buổi và từng học sinh:
  - Thái độ: Ngoan / Chưa ngoan. Bắt buộc ghi lý do nếu Chưa ngoan.
  - Lắp ráp (chỉ Robotic): Chưa hoàn thành / Hoàn thành / Hoàn thành và có sáng tạo. Bắt buộc ghi lý do nếu Chưa hoàn thành.
  - Lập trình: Chưa hiểu lệnh / Nhớ lệnh / Hiểu lệnh / Áp dụng vào bài học tốt / Sử dụng lệnh thành thạo. Mức cao hơn bao hàm các mức thấp hơn. Với ba mức đầu, bắt buộc nhập nội dung cần cải thiện.
- Cách tính điểm cân bằng:
  - Robotic: `(Thái độ + Lắp ráp + Lập trình) / 3`.
  - Coding: `(Thái độ + Lập trình) / 2`.
  - Thái độ: Ngoan = 1, Chưa ngoan = 0. Lắp ráp: Chưa hoàn thành = 0, Hoàn thành hoặc Có sáng tạo = 1. Lập trình = mức 0–4 chia 4.
  - Học sinh cần đạt **trên 2/3** tổng điểm mới nhận một lượt quay. Ví dụ Robotic 2/3 chính xác chưa đủ; phải lớn hơn 66,67%.
- Mỗi khóa có 13 buổi đánh giá và tuần 14 kiểm tra. Chọn ngày buổi 1 để tính các tuần tiếp theo. Có thể chèn tuần nghỉ sau buổi bất kỳ; các buổi phía sau tự lùi 7 ngày.
- Buổi đã qua mà không có đánh giá sẽ hiển thị 0 điểm. Có thể đánh dấu cả buổi nghỉ để không tính điểm cho lớp.
- Xuất nhận xét ra tệp TXT. Có mẫu nhận xét không cần AI và tùy chọn viết lại bằng Gemini.
- Một lượt quay trên mỗi học sinh đủ điều kiện ở mỗi buổi; lượt chưa dùng được giữ lại. Có 30 thú, 6 bậc hiếm, hiệu ứng trứng nở và âm thanh tổng hợp bằng Web Audio API.
- Sổ sưu tập riêng cho từng học sinh. Thú bị trùng được đổi thành mảnh sao.
- Bảo hiểm nhóm cao cấp: tỉ lệ gốc của Epic/Legendary/Mythic là 18% (10%/6%/2%). Từ lượt 5, mỗi lượt chưa trúng nhóm này cộng thêm 12% Soft Pity, phân bổ chủ yếu cho Epic và Legendary. Lượt thứ 10 là Hard Pity, chắc chắn ra nhóm cao cấp theo tỉ lệ nội bộ 55% Epic, 33% Legendary, 12% Mythic. Nếu trong cùng buổi đã có Legendary hoặc Mythic, các lượt sau trong buổi đó không nhận bonus Soft Pity. Trúng Epic giảm một nửa bộ đếm; trúng Legendary hoặc Mythic đặt lại bộ đếm.
- Xuất/nhập bản sao lưu JSON, bao gồm cả ảnh học sinh.

## 2. Chạy thử trên laptop

Không mở `index.html` bằng cách nhấp đúp vì trình duyệt có thể chặn JavaScript module và Service Worker. Dùng một web server cục bộ:

**Cách A — VS Code**

1. Mở thư mục dự án bằng VS Code.
2. Cài tiện ích Live Server.
3. Nhấp phải `index.html` → **Open with Live Server**.

**Cách B — Python**

```bash
cd classroom-companion
python -m http.server 8000
```

Mở `http://localhost:8000`.

Khi chưa cấu hình Firebase, dữ liệu được lưu trên trình duyệt hiện tại. Chế độ này phù hợp để thử phần mềm, nhưng điện thoại và laptop sẽ có dữ liệu tách biệt.

## 3. Đưa lên GitHub Pages

1. Tạo một repository GitHub, ví dụ `classroom-companion`.
2. Đưa toàn bộ nội dung thư mục này lên nhánh `main` (giữ nguyên cấu trúc `assets`, `js`, `cloudflare-worker`).
3. Vào **Settings → Pages**.
4. Ở **Build and deployment**, chọn **Deploy from a branch**; branch `main`, folder `/ (root)`; nhấn Save.
5. Mở địa chỉ GitHub Pages được cấp, thường có dạng `https://TEN-TAI-KHOAN.github.io/classroom-companion/`.
6. Mở trang một lần khi có mạng để trình duyệt tải các tài nguyên. Sau đó có thể cài PWA từ menu trình duyệt trên thiết bị hỗ trợ.

GitHub Pages chỉ host các tệp giao diện tĩnh. Nó **không tự cung cấp cơ sở dữ liệu**. Để dùng chung dữ liệu trên điện thoại và laptop, hãy cấu hình Firebase ở phần tiếp theo.

## 4. Bật đồng bộ Firebase giữa các thiết bị

Dùng cùng một tài khoản email/password trên laptop và điện thoại. Cấu hình Firebase chỉ cần thực hiện một lần.

1. Mở [Firebase Console](https://console.firebase.google.com/) và tạo project.
2. Thêm một Web App trong Project Settings. Sao chép `apiKey`, `authDomain`, `projectId`, `appId` vào `firebase-config.js`.
3. Trong Firebase Console → **Authentication → Sign-in method**, bật **Email/Password**.
4. Vào **Authentication → Settings → Authorized domains**, thêm domain GitHub Pages của bạn (ví dụ `TEN-TAI-KHOAN.github.io`) nếu chưa có trong danh sách.
5. Vào **Firestore Database** và tạo database.
6. Trong tab **Rules**, dùng rules giới hạn dữ liệu theo UID đăng nhập:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/classes/{classId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

7. Commit `firebase-config.js` đã điền cấu hình lên GitHub. Firebase Web API key là thông tin cấu hình phía client, không phải khóa bí mật; quyền truy cập dữ liệu được bảo vệ bởi Authentication và Firestore Rules. Không đưa service-account key lên GitHub.
8. Mở app → **Cài đặt & dữ liệu** → tạo tài khoản hoặc đăng nhập. Dùng chính tài khoản đó trên điện thoại và laptop.

**Lưu ý về ảnh chân dung:** dữ liệu lớp, học sinh, đánh giá, lịch, lượt quay và sưu tập được đồng bộ qua Firestore. Ảnh chân dung nằm trong IndexedDB cục bộ để tránh đưa ảnh vào một document Firestore. Khi đổi thiết bị, tải bản sao lưu JSON từ thiết bị có ảnh rồi chọn **Khôi phục từ JSON** trên thiết bị mới. Các bản ghi lớp thông thường được lưu thành một document cho mỗi lớp; app cảnh báo khi dữ liệu gần chạm giới hạn an toàn 850 KB/document.

Nếu chỉ dùng một thiết bị, không cần cấu hình Firebase; hãy sao lưu định kỳ.

## 5. Bật Gemini để viết lại nhận xét (tùy chọn)

Gemini không bắt buộc. App đã có mẫu nhận xét cục bộ. Nếu muốn câu chữ tự nhiên hơn:

1. Tạo Gemini API key qua [Google AI Studio](https://aistudio.google.com/).
2. Tạo Cloudflare Worker mới, dán nội dung `cloudflare-worker/worker.js`.
3. Trong Worker → Settings → Variables and Secrets, thêm **Secrets**:
   - `GEMINI_API_KEY`: API key của Gemini.
   - `APP_TOKEN`: một chuỗi dài, khó đoán do bạn tự tạo.
4. Thêm biến thường `ALLOWED_ORIGIN` bằng origin trang GitHub Pages, ví dụ `https://TEN-TAI-KHOAN.github.io`. Nếu dùng domain riêng, ghi origin của domain đó. Khi thử local, có thể thêm `http://localhost:8000`, phân cách bằng dấu phẩy.
5. Deploy Worker. Sao chép URL Worker.
6. Trong app → **Cài đặt & dữ liệu → Gemini hỗ trợ viết nhận xét**, nhập Worker endpoint và cùng `APP_TOKEN`, sau đó lưu.
7. Vào tab **Đánh giá** của lớp, chọn buổi học, nhấn **Viết lại bằng Gemini**. Đọc và chỉnh sửa nhận xét trước khi gửi phụ huynh; xuất TXT sau khi kiểm tra.

Worker dùng model mặc định `gemini-3.1-flash-lite`. Có thể đổi bằng biến `GEMINI_MODEL` trên Cloudflare Worker. Google hiện liệt kê model này trong bảng vòng đời và ghi ngày nghỉ hưu là ngày 7/5/2027 hoặc muộn hơn; khi cần, có thể chuyển sang `gemini-3.5-flash-lite` bằng cách đổi biến môi trường, không phải sửa giao diện. Không dán Gemini API key vào `app.js`, `firebase-config.js`, hoặc bất kỳ tệp GitHub Pages nào. Chỉ Worker giữ API key.

Khi bật Gemini, tên học sinh và tóm tắt đánh giá sẽ được gửi tới Worker và Google Gemini để tạo văn bản; ảnh chân dung không được gửi. Chỉ bật tính năng này khi nhà trường/đơn vị quản lý cho phép và bạn đã cân nhắc quy định bảo vệ dữ liệu học sinh.

## 6. Dùng phần mềm hằng ngày

1. **Tạo lớp:** ở trang Tổng quan, nhấn Tạo lớp mới, nhập tên, loại lớp và ngày học buổi 1.
2. **Thêm học sinh:** mở lớp → Học sinh → Thêm học sinh. Có thể bỏ qua ảnh và thêm sau.
3. **Đầu buổi/cuối buổi:** mở lớp → Đánh giá → chọn buổi tương ứng → chọn học sinh → nhập các mức đánh giá và lý do nếu được yêu cầu → Lưu.
4. **Nhập bằng điện thoại:** nhấn Nhập nhận xét nhanh trên thanh đầu trang (hoặc mở lớp và nhấn Nhận xét), chọn buổi và học sinh.
5. **Kiểm tra lịch:** tab Lịch học. Để thêm tuần nghỉ, nhấn Thêm tuần nghỉ và chọn nghỉ sau buổi nào. Tuần kiểm tra vẫn là tuần cuối.
6. **Cuối buổi:** chọn Xuất nhận xét TXT. Nếu cấu hình Gemini, hãy dùng Viết lại bằng Gemini trước khi xuất.
7. **Phần thưởng:** học sinh đủ điều kiện sẽ xuất hiện trong Góc phần thưởng. Nhấn Mở trứng để xem hoạt ảnh. Lượt chưa dùng vẫn nằm trong danh sách.
8. **Sao lưu:** vào Cài đặt & dữ liệu → Tải bản sao lưu JSON. Tệp này có thông tin lớp, đánh giá và ảnh chân dung; không chia sẻ công khai.

## 7. Thêm thú mới vào Dex

Mỗi thú gồm một ảnh và một đối tượng thông tin. Ví dụ muốn thêm thú thứ 31:

1. Chuẩn bị ảnh PNG hoặc WebP hình vuông/chân dung, nên dùng nền đơn giản và chủ thể nằm giữa.
2. Đặt tên ảnh `assets/animals/animal_31.webp`.
3. Mở `js/animals.js`, tìm mảng `EXTRA_ANIMALS` ở gần cuối file.
4. Thêm đối tượng mới, ví dụ:

```js
{
  id: 'animal-31',
  name: 'Hỏa Điểu Bình Minh',
  rarity: 'legendary',
  rarityLabel: 'Huyền thoại',
  rarityColor: '#ffc857',
  stage: 5,
  description: 'Mang ánh sáng và hy vọng đến vùng đất mới.',
  image: './assets/animals/animal_31.webp'
}
```

5. Nếu dùng GitHub Pages, commit cả ảnh và file `animals.js`. Dex tự tăng tổng số thú theo `ANIMALS.length`. Ổn

`rarity` phải là một trong: `common`, `uncommon`, `rare`, `epic`, `legendary`, `mythic`. Bậc hiếm và xác suất quay được khai báo ở đầu `js/animals.js`. Khi thêm hẳn bậc hiếm mới, cần bổ sung tier trong `RARITIES` và điều chỉnh hàm `rollAnimal`.

## 8. Cấu trúc dự án

```text
classroom-companion/
├── index.html
├── styles.css
├── manifest.webmanifest
├── sw.js
├── firebase-config.js
├── README.md
├── js/
│   ├── app.js
│   ├── animals.js
│   ├── storage.js
│   └── firebase-sync.js
├── assets/
│   ├── app-icon.svg
│   └── animals/
│       ├── animal_01.webp
│       └── ... animal_30.webp
└── cloudflare-worker/
    ├── worker.js
    └── README.md
```

## 9. Lưu ý và giới hạn phiên bản này

- Đây là web app tĩnh, không cần cài phần mềm trên laptop. Các chức năng cơ bản chạy trong trình duyệt. Dữ liệu cục bộ không được mã hóa; nên khóa thiết bị, không dùng chung trình duyệt công cộng và không chia sẻ tệp backup.
- Chưa có phân quyền nhiều giáo viên trong cùng lớp; mỗi Firebase account là một không gian dữ liệu riêng.
- Đồng bộ ảnh chân dung được thực hiện qua file backup/restore, không tự upload ảnh lên đám mây.
- Khi hai thiết bị cùng sửa chính xác một lớp tại cùng thời điểm, thay đổi đồng bộ sau cùng có thể ghi đè nội dung trước đó. Nên tránh chỉnh sửa đồng thời cùng một bản ghi.
- Mặc định mẫu nhận xét cục bộ không thay thế việc đọc lại của giáo viên. Nội dung do AI tạo cũng cần được kiểm tra trước khi dùng.
- Các hiệu ứng âm thanh được tổng hợp bằng Web Audio API nên không cần tải tệp âm thanh riêng.
