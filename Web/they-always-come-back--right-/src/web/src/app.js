const express = require("express");
const helmet = require("helmet");
// const cors = require("cors");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const path = require("path");
const crypto = require("crypto");
const fileLogger = require("./middleware/fileLogger.middleware");

const authRouter = require("./routes/auth.routes");
const productRouter = require("./routes/product.routes");
const subscriptionPlanRouter = require("./routes/subscriptionPlan.routes");
const subscriptionRouter = require("./routes/subscription.routes");
const healthRouter = require("./routes/health.routes");
const supportRouter = require("./routes/support.routes");
const accountRouter = require("./routes/account.routes");
const adminRouter = require("./routes/admin.routes");
const dashboardRouter = require("./routes/dashboard.routes");
const webRouter = require("./routes/web.routes");

const AppError = require("./utils/error.utils");
const loggerMiddleware = require("./middleware/logger.middleware");
const errorHandler = require("./middleware/error.middleware");

const app = express();
if (!process.env.SESSION_SECRET) throw new Error("SESSION_SECRET is required");

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.static(path.join(__dirname, "public")));

app.use(fileLogger);
app.use(loggerMiddleware);

app.use((req, res, next) => {
  res.locals.nonce = crypto.randomBytes(16).toString("base64");
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        scriptSrc: [(req, res) => `'nonce-${res.locals.nonce}'`],
        styleSrc: [(req, res) => `'nonce-${res.locals.nonce}'`],
        imgSrc: ["*", "data:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        baseUri: null,
        formAction: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
    strictTransportSecurity: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }),
);

app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60 * 1000,
      sameSite: "lax",
    },
  }),
);

app.use((req, res, next) => {
  res.locals.user =
    req.session && req.session.userId
      ? {
          id: req.session.userId,
          role: req.session.role,
          email: req.session.email,
          name: req.session.name || req.session.email,
        }
      : null;
  res.locals.theme =
    (req.session && req.session.theme) ||
    (req.cookies && req.cookies.theme) ||
    "dark";
  next();
});

app.use("/api/auth", authRouter);
app.use("/api/product", productRouter);
app.use("/api/subscription-plan", subscriptionPlanRouter);
app.use("/api/subscription", subscriptionRouter);
app.use("/api/support", supportRouter);
app.use("/api/account", accountRouter);
app.use("/api/admin", adminRouter);
app.use("/api/health", healthRouter);

app.use("/dashboard", dashboardRouter);

app.use("/", webRouter);

app.use((req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
});

app.use(errorHandler);

module.exports = app;
