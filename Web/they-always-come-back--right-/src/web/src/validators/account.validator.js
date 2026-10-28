const { z } = require("zod");

exports.updatePreferencesSchema = z.object({
  theme: z.enum(["light", "dark"]).optional(),
});

exports.updateProfileSchema = z.object({
  name: z
    .string({ required_error: "Name is required" })
    .min(1, "Name is required")
    .max(100, "Name is too long"),
  bio: z.string().max(2000, "Bio is too long").optional(),
});
