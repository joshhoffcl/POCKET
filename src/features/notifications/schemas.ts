import { z } from "zod";
import { pageNumber } from "../../lib/validation.ts";

export const notificationFilterSchema = z.object({
  show: z.enum(["all", "unread"]).catch("all"),
  page: pageNumber,
});
export type NotificationFilters = z.output<typeof notificationFilterSchema>;
