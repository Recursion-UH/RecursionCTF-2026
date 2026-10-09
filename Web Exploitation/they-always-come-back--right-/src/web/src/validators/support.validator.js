const { z } = require("zod");

exports.createTicketSchema = z.object({
  title: z.string().min(5, "Title must be at least 5 characters").max(128),
  description: z
    .string()
    .min(20, "Description must be at least 20 characters")
    .max(20000, "Description too long"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
});
