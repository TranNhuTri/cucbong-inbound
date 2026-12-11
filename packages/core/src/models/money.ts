import { z } from "zod";

// CNY is stored as whole fen (1/100 yuan) so sums never drift; convert only at the edge.
export const moneySchema = z.number().int().nonnegative();
