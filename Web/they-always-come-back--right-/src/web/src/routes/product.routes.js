const express = require("express");
const productController = require("../controllers/product.controller");
const authMiddleware = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/rbac.middleware");
const validate = require("../middleware/validate.middleware");
const {
  createSchema,
  updateSchema,
} = require("../validators/product.validator");

const productRouter = express.Router();

productRouter.use(authMiddleware);
productRouter.use(authorizeRoles("ADMIN"));

productRouter.get("/", productController.getAll);
productRouter.get("/:id", productController.getOne);
productRouter.post(
  "/",
  validate({ body: createSchema }),
  productController.create,
);
productRouter.put(
  "/:id",
  validate({ body: updateSchema }),
  productController.update,
);
productRouter.delete("/:id", productController.delete);

module.exports = productRouter;
