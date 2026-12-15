## Tóm tắt
<!-- 1–3 câu: PR này làm gì và vì sao. -->

## Task / Milestone
<!-- Ví dụ: M4 T6, docs/plan/M4-MULTI-USER-DEPLOY.md -->

## Thay đổi chính
-
-

## Cách kiểm tra
- [ ] `pnpm test` (hoặc lệnh liên quan) pass
- [ ] Đã chạy thử thủ công: <!-- mô tả ngắn, hoặc "không cần" -->

## Checklist
- [ ] Nhánh tạo từ `main` mới nhất, đúng tên `<type>/<name>`
- [ ] Không commit secret, `.env`, dữ liệu cá nhân (tên/SĐT/địa chỉ) hay raw capture
- [ ] Type và schema mới nằm trong `packages/core`
- [ ] Chỉ `apps/server/src/parsers/1688/` biết format 1688; extension không parse
- [ ] Không sửa test để cho qua
- [ ] Đã cập nhật `docs/plan/` và status trong `CLAUDE.md` nếu trạng thái dự án đổi
- [ ] Nhãn UI bằng tiếng Việt, identifier bằng tiếng Anh

## Ghi chú cho reviewer
<!-- Rủi ro, việc chưa làm, mục cần user kiểm tra thủ công. Bỏ trống nếu không có. -->
