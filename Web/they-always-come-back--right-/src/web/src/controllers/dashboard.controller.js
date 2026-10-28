const prisma = require("../config/database");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const { parsePreferences } = require("../utils/preferences.utils");

function signAdminToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "24h" },
  );
}

function loginLocals(error) {
  return {
    title: "tacbr - Admin sign in",
    active: "login",
    authOnly: true,
    action: "/dashboard/login",
    admin: true,
    error: error || null,
  };
}

exports.loginPage = (req, res) => {
  res.render("auth/login", loginLocals());
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res
        .status(401)
        .render("auth/login", loginLocals("Invalid email or password."));
    }

    if (user.role !== "ADMIN") {
      return res
        .status(403)
        .render("auth/login", loginLocals("Admin access only."));
    }

    req.session.userId = user.id;
    req.session.role = user.role;
    req.session.email = user.email;
    req.session.name = user.name;
    req.session.theme = parsePreferences(user.preferences).theme;

    res.cookie("admin_token", signAdminToken(user), {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000,
    });

    res.redirect("/dashboard/admin");
  } catch (error) {
    next(error);
  }
};

exports.adminDashboard = async (req, res, next) => {
  try {
    if (!req.session.userId || req.session.role !== "ADMIN") {
      return res.redirect("/dashboard/login");
    }

    res.set("Cache-Control", "private, max-age=600");
    res.render("admin-dashboard", {
      admin: {
        id: req.session.userId,
        email: req.session.email,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.adminProducts = async (req, res, next) => {
  try {
    if (!req.session.userId || req.session.role !== "ADMIN") {
      return res.redirect("/dashboard/login");
    }

    const products = await prisma.product.findMany({
      include: {
        plans: {
          orderBy: { price: "asc" },
          include: { _count: { select: { subscribers: true } } },
        },
      },
      orderBy: { id: "asc" },
    });

    res.set("Cache-Control", "no-store");
    res.render("dashboard-products", {
      admin: {
        id: req.session.userId,
        email: req.session.email,
      },
      products,
    });
  } catch (error) {
    next(error);
  }
};

exports.logout = (req, res) => {
  req.session.destroy();
  res.clearCookie("admin_token");
  res.redirect("/dashboard/login");
};
