const express = require("express");
const router = express.Router();
const adminController = require("../controllers/admin.controller");
const authMiddleware = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/rbac.middleware");

router.use(authMiddleware);
router.use(authorizeRoles("ADMIN"));

router.post("/tickets/:id/update", adminController.updateTicketStatus);
router.get("/tickets", adminController.listTickets);
router.get("/overview", adminController.getOverview);
router.get("/stats", adminController.getStats);

module.exports = router;
