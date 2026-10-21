const express = require("express");
const subscriptionPlanController = require("../controllers/subscriptionPlan.controller");
const authMiddleware = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/rbac.middleware");
const validate = require("../middleware/validate.middleware");
const {
  createSchema,
  updateSchema,
} = require("../validators/subscriptionPlan.validator");

const router = express.Router();

router.use(authMiddleware);
router.use(authorizeRoles("ADMIN"));

router.get("/", subscriptionPlanController.getAll);
router.get("/:id", subscriptionPlanController.getOne);
router.post(
  "/",
  validate({ body: createSchema }),
  subscriptionPlanController.create,
);
router.put(
  "/:id",
  validate({ body: updateSchema }),
  subscriptionPlanController.update,
);
router.delete("/:id", subscriptionPlanController.delete);

module.exports = router;
