const express = require("express");
const router = express.Router();
const accountController = require("../controllers/account.controller");
const authMiddleware = require("../middleware/auth.middleware");
const validate = require("../middleware/validate.middleware");
const {
  updatePreferencesSchema,
  updateProfileSchema,
} = require("../validators/account.validator");

router.use(authMiddleware);

router.put(
  "/profile",
  validate({ body: updateProfileSchema }),
  accountController.updateProfile,
);

router.put(
  "/preferences",
  validate({ body: updatePreferencesSchema }),
  accountController.updatePreferences,
);

module.exports = router;
