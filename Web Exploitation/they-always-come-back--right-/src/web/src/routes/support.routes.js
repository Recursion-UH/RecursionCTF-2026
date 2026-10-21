const express = require("express");
const router = express.Router();
const supportController = require("../controllers/support.controller");
const authMiddleware = require("../middleware/auth.middleware");
const validate = require("../middleware/validate.middleware");
const { createTicketSchema } = require("../validators/support.validator");

router.use(authMiddleware);

router.post(
  "/",
  validate({ body: createTicketSchema }),
  supportController.createTicket,
);
router.get("/", supportController.getMyTickets);
router.get("/:id", supportController.getTicket);

module.exports = router;
