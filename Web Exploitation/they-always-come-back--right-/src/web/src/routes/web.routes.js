const express = require("express");
const router = express.Router();
const webController = require("../controllers/web.controller");
const requireUser = require("../middleware/requireUser.middleware");

router.get("/", webController.landing);

router.get("/login", webController.loginPage);
router.get("/register", webController.registerPage);
router.post("/logout", webController.logout);

router.get("/terms", webController.terms);
router.get("/privacy", webController.privacy);

router.get("/app", requireUser, webController.dashboard);
router.get("/app/products", requireUser, webController.products);
router.get("/app/subscriptions", requireUser, webController.subscriptions);
router.get("/app/support", requireUser, webController.support);
router.get("/app/support/:id", requireUser, webController.ticketDetail);
router.get("/app/account", requireUser, webController.account);

module.exports = router;
