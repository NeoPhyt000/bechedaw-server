import { z } from "zod";

export const saleStatusSchema = z.object({
  status: z.enum(["shipped", "delivered"], "Choose shipped or delivered"),
});
