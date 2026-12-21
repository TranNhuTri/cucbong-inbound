# Hướng dẫn nghiệm thu M2/T8 (đơn thật)

Dành cho người chạy thử cùng 2-3 nhân viên. Mục tiêu của T8 (xem `M2-SEO-CONTENT.md`): tất cả sản phẩm của một đơn thật có tên và mô tả SEO, sheet Raw trong Excel đúng, và ghi lại những gì cần chỉnh trong hướng dẫn viết (guideline). Kết quả chất lượng do người đọc phán đoán; test tự động chỉ kiểm cấu trúc.

Không dán token, email hay dữ liệu liên hệ vào báo cáo, ảnh chụp màn hình hay chat.

## 0. Chuẩn bị (người quản lý, làm một lần)

| # | Việc | Cách kiểm tra |
| --- | --- | --- |
| 1 | PR của T7 đã merge và Render đã deploy bản `main` mới nhất | Mở `<địa chỉ app>/api/health` thấy `{"ok":true,...}`; trang Cài đặt có hai thẻ "Kết nối AI (MCP)" và "Thông tin SEO của shop" |
| 2 | Đối chiếu giới hạn trên Seller Center: độ dài tên tối thiểu và tối đa, mô tả tối thiểu và tối đa, có cho hashtag không, ký tự đặc biệt nào bị cấm | Ghi vào bảng ở mục 6. Nếu khác 120 / 3.000 / 20, báo để đổi hằng số `MAX_NAME_CHARS`, `MAX_DESCRIPTION_CHARS`, `MIN_NAME_CHARS` (một chỗ duy nhất trong `packages/core/src/mcp/limits.ts`) |
| 3 | Điền "Khối thông tin shop" (đổi trả, lưu ý màu...) ở Cài đặt | Giữ ngắn: khối này tính vào giới hạn 3.000 ký tự và hệ thống tự nối vào cuối mô tả |
| 4 | Chọn một đơn thật có nhiều sản phẩm (tốt nhất đơn 50 sản phẩm) đã lấy đủ snapshot | Trang chi tiết đơn có mục "Nội dung SEO" với đủ thẻ sản phẩm; sản phẩm thiếu snapshot sẽ có ít thông số hơn |
| 5 | Chọn ít nhất 3 đơn nhỏ thuộc các loại hàng khác nhau (văn phòng phẩm, phụ kiện tóc, quà tặng) nếu có | Để so chất lượng theo loại hàng (quyết định D1: chưa có cột danh mục) |

## 1. Mỗi người thử: kết nối app Claude

1. Đăng nhập app, vào **Cài đặt > Kết nối AI (MCP)**, bấm **Tạo mã kết nối AI**. Mã chỉ hiện một lần; làm theo đúng các ô được hiện (địa chỉ, header, lệnh).
2. Thêm vào đúng app mình dùng:
   - **Claude Code:** dán dòng lệnh `claude mcp add ...` vào terminal.
   - **claude.ai hoặc Claude Desktop:** Connectors, thêm connector tùy chỉnh, nhập địa chỉ, thêm Request header `Authorization` với giá trị `Bearer <mã>`.
3. Ghi lại: tên app và phiên bản, gói Claude đang dùng (miễn phí, cá nhân trả phí, nhóm), có thêm được header không, có phải duyệt gì thêm không. Đây là thông tin T0 còn thiếu.
4. Nếu sai mã hoặc đổi mã: connector không sửa được, phải gỡ rồi thêm lại.

Nếu app báo lỗi kết nối: thử mở trang web của app trước một lần (máy chủ Render miễn phí có thể đang ngủ, lần gọi đầu có thể mất khoảng một phút) rồi thử lại. Ghi lại thời gian chờ.

## 2. Chạy trên một đơn

1. Mở trang chi tiết của đơn, mục **Nội dung SEO**, bấm **Sao chép lệnh cho AI**.
2. Dán vào Claude (hoặc dùng prompt `write_seo_for_order` với mã đơn: Claude Code gõ `/mcp__cucbong__write_seo_for_order`, claude.ai chọn từ nút **+**).
3. Cho AI chạy đến hết. Hướng dẫn bảo AI viết theo nhóm 3-5 sản phẩm, sửa mục bị từ chối tối đa 3 lần rồi báo lại.
4. Trong lúc đó, để trang chi tiết đơn mở: các thẻ sản phẩm phải tự điền sau mỗi lần AI lưu (làm mới mỗi 5 giây).
5. Ghi lại: tổng thời gian, số lần AI gọi `save_seo_content` (xem trong log hội thoại), có lần nào AI mất ngữ cảnh hoặc dừng giữa chừng không (đặc biệt với 50 sản phẩm), có lần nào bị báo quá nhiều lần gọi (thông báo "Gọi quá nhanh") không.

## 3. Đọc kết quả (cho từng sản phẩm, đánh dấu đạt hay không)

| Tiêu chí | Cách kiểm tra |
| --- | --- |
| Không bịa thông số | Đối chiếu từng thông số trong mô tả (chất liệu, kích thước, số lượng) với bảng thông số 1688 của sản phẩm |
| Không còn chữ Trung Quốc | Tìm trong tên và mô tả |
| Tên trong giới hạn | Bộ đếm trong thẻ không đỏ; tên không quá ngắn, không lặp từ khóa, không ký tự lạ |
| Mô tả đủ ý và đúng giọng | Có công dụng, chất liệu, kích thước (nếu có dữ liệu), dịp dùng; hashtag 3-5 cái ở cuối; không quá mỏng khi thông số ít |
| Từ khóa | Tên có từ khóa người mua thật sự tìm; không nhồi |
| Cảnh báo | Thẻ nào còn cảnh báo thì ghi mã cảnh báo và có phải cảnh báo đúng hay không (ví dụ thương hiệu thật tên "Best" bị báo từ cấm) |
| Khối thông tin shop | Hiện bên dưới mô tả, không bị lặp hai lần |

Sau đó sửa tay vài thẻ trên web (đổi tên, bấm **Lưu**), kiểm tra bộ đếm và cảnh báo cập nhật sau khi lưu.

## 4. Kiểm tra bảo vệ nội dung và quyền

1. Bảo AI chạy lại cùng đơn **không** dùng overwrite: sản phẩm đã có nội dung phải được giữ nguyên (`already_has_content`), nội dung bạn vừa sửa tay không bị mất.
2. Bảo AI "viết lại sản phẩm X, cho phép ghi đè": chỉ sản phẩm đó đổi.
3. Nhập lại đơn từ tiện ích (nhập lại cùng đơn): nội dung SEO không bị ảnh hưởng.
4. Thu hồi mã (Cài đặt hoặc quản lý ở trang Người dùng): lần gọi tiếp theo của Claude phải bị từ chối (401). Tạo mã mới, gỡ và thêm lại connector thì chạy lại được.
5. Khóa một tài khoản thử: mã của người đó phải ngừng dùng được ngay.

## 5. Xuất Excel

1. Ở trang chi tiết đơn bấm **Export**, mở file bằng Excel và bằng Google Sheets.
2. Sheet **Raw**, hai cột cuối **Tên SEO** và **Mô tả SEO**:
   - nội dung nằm ở dòng đầu của mỗi sản phẩm; các dòng phân loại sau trống;
   - mô tả có khối thông tin shop ở cuối, một lần;
   - sản phẩm chưa có nội dung vẫn có dòng, ô SEO tô màu cam nhạt;
   - chiều cao hàng cố định nên đoạn dài không hiện hết, nhưng bấm vào ô thấy đủ.
3. Sao chép thử một tên và một mô tả vào form tạo sản phẩm trên Seller Center: có bị từ chối hay đổi ký tự không (xuống dòng, hashtag, ký tự đặc biệt).

## 6. Báo cáo (điền sau khi thử)

| Mục | Ghi |
| --- | --- |
| Người thử, app và phiên bản, gói Claude | |
| Header Bearer có hoạt động không, cần duyệt gì thêm | |
| Đơn thử, số sản phẩm | |
| Tổng thời gian, số lần lưu, có dừng giữa chừng không | |
| Lần gọi đầu sau khi máy chủ ngủ: chờ bao lâu, có lỗi không | |
| Số sản phẩm đạt hết tiêu chí mục 3 / tổng số | |
| Các lỗi lặp lại (giọng văn, bịa thông số, mô tả mỏng, cấu trúc tên, hashtag, từ cấm đoán sai...) | |
| Giới hạn Seller Center (tên tối thiểu / tối đa, mô tả tối thiểu / tối đa, hashtag, ký tự đặc biệt) | |
| So sánh có và không có từ khóa ưu tiên (mục 7) | |
| Excel: đúng / sai chỗ nào | |

## 7. So sánh từ khóa ưu tiên (D12)

1. Chạy một đơn nhỏ như mục 2 khi ô **Từ khóa ưu tiên** còn trống. Lưu lại kết quả (chụp hoặc dán ra ngoài).
2. Lấy từ khóa thật: gợi ý tìm kiếm trên Shopee hoặc công cụ từ khóa; dán vào ô **Từ khóa ưu tiên** ở Cài đặt (mỗi dòng một nhóm theo loại hàng), bấm **Lưu cài đặt**.
3. Cho AI viết lại cùng đơn với overwrite. So sánh: từ khóa có vào tên và đầu mô tả không, có bị nhồi không, có tự nhiên không.

AI không biết lượt tìm kiếm thật trên Shopee, chỉ áp dụng các quy tắc và từ khóa bạn cung cấp. Không có gì đảm bảo thứ hạng.

## 8. Điều kiện đạt

- Tất cả sản phẩm của đơn thật có tên và mô tả, không còn sản phẩm bị tô màu trong Excel.
- Không có thông số bịa, không còn chữ Trung Quốc, tên trong giới hạn.
- Nội dung đã có không bị ghi đè khi không dùng overwrite; thu hồi mã có hiệu lực ngay.
- Excel đúng trên cả Excel và Google Sheets.
- Báo cáo mục 6 đã điền và các điều chỉnh guideline đã được ghi lại.

Khi đạt: người dùng xác nhận, rồi đánh dấu M2 hoàn thành trong `PLAN.md` và `CLAUDE.md`, và ghi kết quả T0 còn thiếu (mục "Not recorded" trong Summary của T0).

## Cách báo kết quả để chỉnh guideline

Gửi cho Claude: tên sản phẩm (không cần dữ liệu liên hệ), nội dung AI viết, điều bạn thấy sai và nội dung bạn muốn. Claude sửa các hằng số trong `apps/server/src/seo/guidelines.ts`, mỗi lần chỉnh là một commit nhỏ; sau đó chạy lại cùng đơn với overwrite để so sánh.
