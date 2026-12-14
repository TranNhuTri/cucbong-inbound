import { z } from "zod";

// "01 - <product name>": the number keeps folder order equal to order-line order.
// No path separators or other characters Windows forbids in a folder name.
const FOLDER_NAME = /^\d{2} - [^\\/:*?"<>|]+$/;

// The server only plans; the extension downloads the images in the user's browser.
export const imagePlanResponseSchema = z.object({
  orderId: z.string().min(1),
  folders: z.array(
    z.object({
      folder: z.string().regex(FOLDER_NAME),
      productId: z.string().min(1),
      imageUrls: z.array(z.url()),
    }),
  ),
});

export type ImagePlanResponse = z.infer<typeof imagePlanResponseSchema>;
