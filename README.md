# Quyền Tarot

Trang Tarot 3D cho Phùng Văn Quyền, thiết kế cho màn hình dọc. Mở trang công khai, chạm để bắt đầu, chạm để lật và vuốt ngang để đổi lá. Vuốt lên trên một lá đã mở để đọc thêm. Mở hết các lá để xem phần tổng kết.

## Đồ họa Ultra

Màn hình chào hiện khi mở trang. Giao diện không có nút hay chú thích thao tác. Các cử chỉ dùng ngay trên bộ bài và lá bài.

- Chạm bộ bài để chia. Chạm lá úp để lật. Vuốt ngang để chuyển lá. Vuốt lên trên lá đã mở để xem chi tiết.
- Khi đã lật hết, chạm lá bất kỳ để xem tổng kết. Chạm hình thu nhỏ để trở lại lá tương ứng. Chạm vào phần chữ để đóng lời giải. Vuốt xuống trên lá bài để về trang chính.
- Nhấn giữ bộ bài để mở thẻ thông tin. Vuốt ngang qua các thẻ cài đặt và chạm thẻ để đổi tùy chọn. Vuốt xuống để đóng. Chế độ nghiêng cần HTTPS và cảm biến được cấp quyền. Chế độ giảm chuyển động bỏ qua màn chào.

Three.js vẽ mặt bài, ánh kim và sao bằng GPU của thiết bị. Nền đền vũ trụ dùng ảnh `public/temple.webp`. Các lớp sao, tinh vân, đài lửa và ánh phản chiếu chuyển động trong `src/temple.css`. Nền dịch chuyển nhẹ khi vuốt bài hoặc bật cảm biến nghiêng. Hoạt ảnh nền tạm dừng khi mở bảng đọc và tắt khi bật Giảm chuyển động.

Hệ thống theo dõi thời gian giữa các khung hình, giảm tải khi chậm và tăng trở lại khi ổn định. Mục tiêu là 60 FPS. Tốc độ thực tế phụ thuộc trình duyệt, nhiệt độ và thiết bị.

| Mức | Số sao động | Tỷ lệ điểm ảnh tối đa | Số điểm ảnh 3D tối đa |
| --- | ---: | ---: | ---: |
| Nhẹ | 10 | 1 | 290.000 |
| Vừa | 18 | 1,35 | 480.000 |
| Cao | 28 | 1,75 | 810.000 |
| Rất cao | 42 | 2,2 | 1.240.000 |
| Ultra | 60 | 2,8 | 1.920.000 |

Trên điện thoại cảm ứng có cạnh ngắn tối đa 430 px CSS và tỷ lệ điểm ảnh từ 2,5 như iPhone 12 Pro, hệ thống bắt đầu tối đa ở mức Cao. Cảnh WebGL giới hạn ở 860.000 điểm ảnh và tỷ lệ 2× kể cả khi tăng mức. Chữ vẫn hiển thị theo độ phân giải gốc. Nếu thiếu WebGL2 hoặc tốc độ vẫn quá thấp ở mức Nhẹ, trang chuyển sang ảnh 2D.

## Triển khai trên Northflank

1. Đưa mã nguồn vào kho Git của bạn. Tạo một [dịch vụ build và deploy](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code) từ kho đó, chọn Dockerfile tại thư mục gốc, build context là thư mục gốc.
2. Tạo biến bí mật lúc chạy `TAROT_KEY` với một giá trị ngẫu nhiên ổn định. Có thể tạo chuỗi bằng lệnh bên dưới trên máy của bạn. Không ghi khóa vào Git. Dùng cùng khóa trên mọi bản sao và giữ qua các lần triển khai. Đổi khóa sẽ đổi kết quả ngay trong ngày.
3. Mở cổng HTTP công khai `8080`. Đặt kiểm tra sức khỏe HTTP GET `/healthz` trên cùng cổng. Không cần đặt lệnh khởi động riêng.
4. Một container là đủ cho nhu cầu cá nhân. Đã chạy thử cục bộ với giới hạn 0,1 CPU và 256 MiB RAM. Cấu hình đích 512 MB RAM, 1 GB đĩa có dư địa cho ứng dụng. Chọn [gói tài nguyên](https://northflank.com/docs/v1/application/billing/resource-plans-and-quotas) có sẵn trong tài khoản. Giới hạn trên dành cho lúc chạy, bước build cần nhiều tài nguyên hơn.
5. Kiểm tra trang chủ và `/api/today` trên tên miền được cấp. Mở bằng hai thiết bị sẽ có cùng ngày, số lá, thứ tự và chiều lá. Mỗi máy lật bài độc lập.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Chạy thử bằng Docker

Ví dụ dưới đây dùng khóa thử công khai trên localhost. Khi chạy bản thật, đặt khóa riêng như trên. Docker dùng Node để biên dịch frontend và Go để nhúng tệp tĩnh vào chương trình. Image cuối chỉ chứa chương trình Go chạy dưới tài khoản thường.

```sh
docker build -t quyen-tarot .
docker run --rm --cpus=0.1 --memory=256m -p 127.0.0.1:8080:8080 -e TAROT_KEY=local-preview-only quyen-tarot
```

Mở http://127.0.0.1:8080/. Cổng mặc định do biến `PORT` điều khiển. Docker bật `APP_ENV=production` và yêu cầu khóa lúc khởi động. Khi chạy trực tiếp bằng Go ở môi trường phát triển, chương trình có khóa thử mặc định.

## Phát triển và kiểm thử

Cần Node.js 22 trở lên và Go 1.24 trở lên. Build frontend trước khi chạy Go vì `go:embed` cần thư mục `dist`. Chạy lại `npm run dev` sau khi sửa mã để cập nhật tệp nhúng.

```sh
npm ci
npm run build
npm test
npm start
```

Khi máy chủ đang chạy, mở terminal thứ hai và chạy `node tests/mobile.js` với Chrome đã cài. Biến `BASE_URL` đổi địa chỉ kiểm thử, mặc định là http://localhost:8080. Script chụp các trạng thái vào `.work/`, dùng dữ liệu mô phỏng riêng trong trình duyệt để kiểm tra cả hai số lá, chế độ giảm chuyển động, máy thiếu WebGL và chuyển ngày.

Chạy `node tests/performance.js` để đo các lần vẽ WebGL trong Chrome, ép chậm và kiểm tra khả năng phục hồi. Cài WebKit bằng `node node_modules/playwright-core/cli.js install webkit` rồi chạy `node tests/iphone.js` để kiểm tra trên WebKit và Chrome với cấu hình màn hình iPhone 12 Pro. Đặt `BASE_URL` về địa chỉ máy chủ đang chạy cho cả ba bài thử. Số đo FPS phản ánh máy chạy kiểm thử. Cần đo trên iPhone thật để xác nhận hiệu năng của điện thoại.

## Cách hoạt động

- `main.go` chỉ dùng thư viện chuẩn. Máy chủ tính kết quả từ ngày UTC+7 và khóa riêng. Chỉ trả ngày hiện tại, không có chức năng truy vấn ngày cũ. Xác suất 5 và 10 lá ngang nhau. Rút không hoàn lại, chiều lá ngẫu nhiên. Không cần ổ bền vững, cơ sở dữ liệu hay tài khoản.
- Một lượt là một **kết quả chung**. Tải lại trang cho phép lật lại cùng bộ bài. Kết quả, lịch sử và tiến độ lật không được lưu vào bộ nhớ trình duyệt. Chỉ tùy chọn giảm chuyển động được giữ cục bộ. Trình duyệt có thể lưu đệm tài nguyên tĩnh như ảnh và font.
- `src/scene.js` dựng lá 3D, lớp ánh kim, quỹ đạo chia bài và hạt sáng bằng Three.js. Chất lượng tự điều chỉnh theo khung hình. Khi không có WebGL2, giao diện chuyển sang ảnh 2D. Vòng hoàng đạo nằm ở `src/astrolabe.js`.
- `src/cards.js` chứa 78 cặp diễn giải xuôi và ngược. `src/reading.js` ghép lời gợi ý theo chủ đề, vị trí, chiều lá và tổng hợp các điểm chung trong trải bài. Các lá cùng chủ đề có thể chung gợi ý. Không cần API AI. Nội dung nhằm gợi mở suy ngẫm.
- Mặt trước dùng bộ Rider–Waite–Smith 1909 của Pamela Colman Smith, bản quét Roses & Lilies của Saskia Jansen từ [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Rider-Waite_tarot_deck_(Roses_%26_Lilies)). Đối chiếu từng lá tại [public/sources.txt](public/sources.txt). Ảnh Hunch Tarot trong thư mục riêng `decks/` không nằm trong bản public. Nền và mặt lưng được tạo riêng bằng ImageGen.
- Font Be Vietnam Pro và Cormorant Garamond được đóng gói cục bộ. Bản build kèm giấy phép font và Three.js.

