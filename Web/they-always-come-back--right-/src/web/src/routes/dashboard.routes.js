const express = require("express");
const router = express.Router();
const dashboardController = require("../controllers/dashboard.controller");

router.get("/login", dashboardController.loginPage);
router.post("/login", dashboardController.login);
router.get("/admin", dashboardController.adminDashboard);
router.get("/products", dashboardController.adminProducts);
router.post("/logout", dashboardController.logout);

module.exports = router;
