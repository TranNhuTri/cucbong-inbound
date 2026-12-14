import { apiErrorSchema, imagePlanResponseSchema, type ImagePlanResponse } from "@cucbong/core";
import { apiRequest, UNAUTHORIZED_TEXT, UNREACHABLE_TEXT } from "./api-request";

export type PlanResult = { ok: true; plan: ImagePlanResponse } | { ok: false; message: string };

// The server decides the folders and the image links; the extension only follows the plan.
export async function fetchImagePlan(entryId: string, scope: "product" | "order"): Promise<PlanResult> {
  const response = await apiRequest(`/api/image-plan?entryId=${encodeURIComponent(entryId)}&scope=${scope}`);
  if (response === null) return { ok: false, message: UNREACHABLE_TEXT };
  if (response.status === 401) return { ok: false, message: UNAUTHORIZED_TEXT };
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(await response.json().catch(() => null));
    return { ok: false, message: error.success ? error.data.message : `Máy chủ không đưa được danh sách ảnh (${response.status}).` };
  }
  const plan = imagePlanResponseSchema.safeParse(await response.json().catch(() => null));
  return plan.success ? { ok: true, plan: plan.data } : { ok: false, message: "Máy chủ trả danh sách ảnh lạ." };
}
