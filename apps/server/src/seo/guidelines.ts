import { MAX_DESCRIPTION_CHARS, MAX_NAME_CHARS, MAX_SAVE_ITEMS, MIN_NAME_CHARS, type GetSeoGuidelinesOutput } from "@cucbong/core";
import { SHOP_INFO_SEPARATOR_CHARS } from "./shop-info";

// How many times the AI may fix a rejected item before it stops and reports (decision D11).
const MAX_FIX_ATTEMPTS = 3;

// One line per product type. The AI recognises the type from the name and specs (decision D1: no category field).
const PRODUCT_TYPE_HINTS = [
  "Phụ kiện tóc (kẹp, bờm, dây buộc): nêu kiểu (càng cua, nơ, mái), chất liệu, kích thước, dùng cho ai và dịp nào.",
  "Quần áo, giày dép: nêu chất liệu, form, size, mùa hoặc dịp mặc, đối tượng (nam, nữ, bé).",
  "Túi, ví, balo: nêu kiểu, chất liệu, kích thước, số ngăn, dùng đi học, đi làm hay du lịch.",
  "Đồ gia dụng, nhà bếp: nêu công dụng, chất liệu, dung tích hoặc kích thước, cách dùng và vệ sinh.",
  "Đồ chơi, quà tặng: nêu độ tuổi phù hợp, chất liệu an toàn, số chi tiết, gợi ý làm quà.",
  "Văn phòng phẩm: nêu loại, kích thước, số lượng trong bộ, màu, dùng cho học sinh hay văn phòng.",
  "Đồ trang trí: nêu phong cách, chất liệu, kích thước, đặt ở đâu, hợp không gian nào.",
  "Phụ kiện điện thoại, điện tử nhỏ: nêu loại thiết bị tương thích, chất liệu, cổng kết nối, độ dài dây.",
];

export function buildGuidelines(input: { shopInfoBlock?: string; priorityKeywords?: string }): GetSeoGuidelinesOutput {
  const block = input.shopInfoBlock?.trim() ?? "";
  const keywords = input.priorityKeywords?.trim() ?? "";
  // The block is added by the system after the AI's text, and counts toward the same limit.
  const budget = MAX_DESCRIPTION_CHARS - (block ? block.length + SHOP_INFO_SEPARATOR_CHARS : 0);

  const sections = [
    `# Hướng dẫn viết tên và mô tả sản phẩm Shopee

Bạn viết tên và mô tả tiếng Việt cho sản phẩm nhập từ 1688, dựa **chỉ** trên tên gốc, bảng thông số và danh sách phân loại được cung cấp. Bạn tự nhận ra loại sản phẩm từ dữ liệu đó. Mục tiêu: Shopee hiểu đúng sản phẩm và người mua muốn bấm vào.

Lưu ý trung thực: bạn không biết lượt tìm kiếm thật trên Shopee. Bạn chỉ áp dụng các quy tắc dưới đây${keywords ? " và các từ khóa ưu tiên của shop" : ""}.`,

    `## Tên sản phẩm (${MIN_NAME_CHARS} đến ${MAX_NAME_CHARS} ký tự, tính cả khoảng trắng)
- Tiếng Việt có dấu, rõ nghĩa, không viết tắt, không emoji hay ký hiệu trang trí, không viết hoa toàn bộ. Chỉ dùng chữ, số và - , . ( ) / + %.
- Cấu trúc: cụm từ chính người Việt hay gõ để tìm sản phẩm (đặt **đầu tên**), rồi chất liệu hoặc kiểu dáng, rồi đối tượng hoặc công dụng, rồi từ đồng nghĩa phổ biến.
- Mỗi từ khóa chính chỉ xuất hiện **một lần**; muốn nhấn mạnh thì dùng từ đồng nghĩa (ví dụ "kẹp tóc" và "kẹp càng cua"). Không nhồi từ khóa, không liệt kê hết ưu điểm, không dùng từ khóa không liên quan.
- Bộ nhiều món ghi "Combo" hoặc "Bộ" kèm số lượng.
- Chỉ ghi thương hiệu nếu là thương hiệu của chính sản phẩm, và luôn kèm vài chữ tiếng Việt mô tả sản phẩm.
- Nên dài khoảng 60 đến ${MAX_NAME_CHARS} ký tự để đủ từ khóa nhưng đọc vẫn tự nhiên như người bán viết.`,

    `## Mô tả sản phẩm (tối đa ${budget} ký tự bạn được viết)
${
  block
    ? `Hệ thống tự thêm khối thông tin của shop vào cuối mô tả, bạn **không viết và không sao chép** khối đó. Khối đó chiếm chỗ trong giới hạn ${MAX_DESCRIPTION_CHARS} ký tự, nên phần bạn viết tối đa ${budget} ký tự.`
    : `Giới hạn ${MAX_DESCRIPTION_CHARS} ký tự cho cả mô tả. Nếu shop có khối thông tin cố định, hệ thống sẽ tự thêm vào cuối; bạn không viết khối đó.`
}
- Mở đầu 1 đến 2 câu nêu sản phẩm là gì, dùng để làm gì, có cụm từ chính.
- Thân bài gạch đầu dòng: điểm nổi bật, thông số (kích thước, chất liệu, màu hoặc họa tiết), gợi ý dùng hoặc làm quà.
- Cuối cùng 3 đến 5 hashtag liên quan trực tiếp đến sản phẩm, mỗi hashtag dạng #tukhoa.
- Giọng thân thiện, dễ đọc trên điện thoại. Không khoe quá mức ("tốt nhất", "số 1", "best"), không dùng "nhái", "fake", "hàng giả".`,

    `## Quy tắc bắt buộc
- Tuyệt đối không bịa chất liệu, kích thước, công dụng hay tính năng không có trong dữ liệu. Thiếu dữ liệu thì viết ngắn, đừng đoán.
- Không để lại chữ hoặc dấu câu tiếng Trung.
- Không thêm thông tin liên hệ, link hay hướng khách sang nơi khác.`,

    `## Gợi ý theo loại sản phẩm
${PRODUCT_TYPE_HINTS.map((hint) => `- ${hint}`).join("\n")}`,
  ];

  if (keywords) {
    sections.push(`## Từ khóa ưu tiên của shop
Đây là các cụm từ người mua thật sự tìm. Hãy dùng chúng khi hợp với sản phẩm, đặt cụm chính ở đầu tên và nhắc lại tự nhiên trong câu mở đầu mô tả. Không dùng cụm không liên quan đến sản phẩm.
${keywords}`);
  }

  sections.push(`## Cách lưu
- Gọi \`save_seo_content\` với tối đa ${MAX_SAVE_ITEMS} sản phẩm mỗi lần. Sản phẩm đã có nội dung sẽ được giữ nguyên (\`already_has_content\`); chỉ thêm \`overwrite: true\` khi người dùng yêu cầu viết lại.
- Kết quả \`rejected\` nghĩa là chưa lưu gì: đọc lý do, sửa đúng chỗ rồi gọi lại. Sửa tối đa ${MAX_FIX_ATTEMPTS} lần cho mỗi sản phẩm. Nếu vẫn không đạt, dừng lại và báo người dùng sản phẩm nào chưa đạt cùng lý do.
- Kết quả \`saved\` kèm cảnh báo nghĩa là đã lưu nhưng nên xem lại; sửa nếu cảnh báo hợp lý.`);

  return { text: sections.join("\n\n"), nameMaxLength: MAX_NAME_CHARS, descriptionMaxLength: MAX_DESCRIPTION_CHARS };
}
