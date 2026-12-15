# Hướng dẫn viết Pull Request

Template nằm ở `.github/pull_request_template.md`; GitHub tự điền vào mô tả khi mở PR. Doc này giải thích cách điền từng mục. Quy trình nhánh và commit xem `GIT-WORKFLOW.md`.

## Tiêu đề
Theo kiểu commit của repo: `type(scope): summary`, tiếng Anh, chữ thường, không dấu chấm cuối.

- `type`: `feat`, `fix`, `refactor`, `docs`, `chore`, `test`
- `scope`: `extension`, `server`, `web`, `core`, `images`, `codex`…
- Task M4 thì thêm mã task, ví dụ `feat(extension): M4 T5 pairing, wake-up retry, snapshot lock`

## Các mục trong template

| Mục | Điền gì |
|---|---|
| Tóm tắt | 1–3 câu: làm gì và **vì sao**. Không chép lại diff. |
| Task / Milestone | Task trong `docs/plan/`, ví dụ `M4 T6`. |
| Thay đổi chính | Gạch đầu dòng theo hành vi (người dùng/hệ thống thấy gì đổi), không liệt kê từng file. |
| Cách kiểm tra | Lệnh đã chạy và kết quả; phần đã thử tay (ví dụ trên đơn 1688 thật). Test chưa chạy thì ghi rõ. |
| Checklist | Tích những mục đã đúng; mục không áp dụng thì gạch bỏ và ghi lý do ngắn. |
| Ghi chú cho reviewer | Rủi ro, việc để lại, mục **chờ user xác nhận thủ công**. |

## Quy tắc riêng của dự án
- Không đưa secret, `.env`, raw capture hay dữ liệu cá nhân vào mô tả, ảnh chụp màn hình hay log (xem `SECURITY.md`).
- Nghiệm thu thủ công chỉ ghi "đã xác nhận" khi user xác nhận; chưa thì ghi "chờ xác nhận".
- Đổi trạng thái dự án thì cập nhật task trong `docs/plan/` và status ở `CLAUDE.md` trong cùng PR.
- Một PR cho một task hoặc một nhóm task; nhánh luôn tách từ `main` mới nhất.
- Mô tả PR do Claude tạo kết thúc bằng dòng `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Ví dụ

```
feat(extension): add image downloads to order pages and popup

## Tóm tắt
Thêm nút tải ảnh trên trang đơn và popup extension, vì server không còn xử lý ảnh.

## Task / Milestone
M4 T5–T6

## Thay đổi chính
- Panel tải ảnh trên trang đơn 1688
- Popup tải ảnh theo đơn đã chọn

## Cách kiểm tra
- [x] `pnpm test` pass
- [x] Chạy thử trên đơn thật: panel và popup đều tải được (user đã xác nhận)
```
