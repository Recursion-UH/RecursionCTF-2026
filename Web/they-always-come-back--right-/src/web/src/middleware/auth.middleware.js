const { verifyToken } = require("../utils/auth.utils");
const AppError = require("../utils/error.utils");
const jwt = require("jsonwebtoken");

const authMiddleware = async (req, res, next) => {
  const candidates = [];

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    candidates.push(authHeader.slice(7));
  }

  if (req.session && req.session.userId) {
    candidates.push(
      jwt.sign(
        { userId: req.session.userId, role: req.session.role },
        process.env.JWT_SECRET,
        { expiresIn: "1h" },
      ),
    );
  }

  if (req.cookies && req.cookies.admin_token) {
    candidates.push(req.cookies.admin_token);
  }

  const tokens = candidates.filter(
    (token) => token && token !== "undefined" && token !== "null",
  );

  if (!tokens.length) {
    return next(new AppError("Authentication required", 401));
  }

  for (const token of tokens) {
    try {
      req.user = verifyToken(token, process.env.JWT_SECRET);
      return next();
    // oxlint-disable-next-line no-unused-vars
    } catch (error) {
      // try the next candidate
    }
  }

  res.clearCookie("admin_token");
  return next(new AppError("Authentication required", 401));
};

module.exports = authMiddleware;
