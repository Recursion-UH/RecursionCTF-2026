const prisma = require("../config/database");
const { parsePreferences } = require("../utils/preferences.utils");
const {
  parsePagination,
  formatPagination,
} = require("../utils/pagination.utils");

const PLAN_TIERS = [
  {
    name: "Basic",
    price: 10,
    blurb: "For individuals getting started with a single tool.",
    featured: false,
  },
  {
    name: "Pro",
    price: 29,
    blurb: "For growing teams that need automation and integrations.",
    featured: true,
  },
  {
    name: "Enterprise",
    price: 99,
    blurb: "Advanced controls, SSO and priority support.",
    featured: false,
  },
];

function loginLocals(extra) {
  return Object.assign(
    {
      title: "tacbr - Sign in",
      active: "login",
      authOnly: true,
      action: "/api/auth/login",
      admin: false,
      apiForm: true,
      error: null,
    },
    extra,
  );
}

function registerLocals(extra) {
  return Object.assign(
    {
      title: "tacbr - Create your account",
      active: "register",
      authOnly: true,
      error: null,
    },
    extra,
  );
}

exports.landing = async (req, res, next) => {
  try {
    const [products, planCount] = await Promise.all([
      prisma.product.findMany({
        include: { plans: true },
        orderBy: { id: "asc" },
      }),
      prisma.subscriptionPlan.count(),
    ]);

    res.render("landing", {
      title: "tacbr - Subscription management for modern teams",
      active: "landing",
      products,
      productCount: products.length,
      planCount,
      planTiers: PLAN_TIERS,
    });
  } catch (error) {
    next(error);
  }
};

exports.loginPage = (req, res) => {
  res.render("auth/login", loginLocals());
};

exports.registerPage = (req, res) => {
  res.render("auth/register", registerLocals());
};

exports.logout = (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("admin_token");
    res.redirect("/");
  });
};

exports.dashboard = async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [subscriptions, tickets, openTickets] = await Promise.all([
      prisma.subscription.findMany({
        where: { userId },
        include: { plan: { include: { product: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.supportTicket.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.supportTicket.count({
        where: { userId, status: { in: ["PENDING", "IN_REVIEW"] } },
      }),
    ]);

    res.render("app/dashboard", {
      title: "tacbr - Dashboard",
      active: "dashboard",
      subscriptions,
      tickets,
      openTickets,
      monthlySpend: subscriptions.reduce((sum, s) => sum + s.plan.price, 0),
    });
  } catch (error) {
    next(error);
  }
};

exports.products = async (req, res, next) => {
  try {
    const [products, subscriptions] = await Promise.all([
      prisma.product.findMany({
        include: { plans: { orderBy: { price: "asc" } } },
        orderBy: { id: "asc" },
      }),
      prisma.subscription.findMany({
        where: { userId: req.session.userId },
        select: { planId: true },
      }),
    ]);

    res.render("app/products", {
      title: "tacbr - Products",
      active: "products",
      products,
      subscribedPlanIds: new Set(subscriptions.map((s) => s.planId)),
    });
  } catch (error) {
    next(error);
  }
};

exports.subscriptions = async (req, res, next) => {
  try {
    const subscriptions = await prisma.subscription.findMany({
      where: { userId: req.session.userId },
      include: { plan: { include: { product: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.render("app/subscriptions", {
      title: "tacbr - Subscriptions",
      active: "subscriptions",
      subscriptions,
    });
  } catch (error) {
    next(error);
  }
};

exports.support = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = { userId: req.session.userId };

    const [tickets, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.supportTicket.count({ where }),
    ]);

    res.render("app/support", {
      title: "tacbr - Support",
      active: "support",
      tickets,
      pagination: formatPagination(total, page, limit),
      flash: req.query.created
        ? "Ticket submitted. Our team will reply soon."
        : null,
    });
  } catch (error) {
    next(error);
  }
};

exports.ticketDetail = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.redirect("/app/support");
    }

    const ticket = await prisma.supportTicket.findFirst({
      where: { id, userId: req.session.userId },
    });
    if (!ticket) {
      return res.redirect("/app/support");
    }

    res.render("app/ticket", {
      title: `tacbr - #${ticket.id} ${ticket.title}`,
      active: "support",
      ticket,
    });
  } catch (error) {
    next(error);
  }
};

exports.account = async (req, res, next) => {
  try {
    const profile = await prisma.user.findUnique({
      where: { id: req.session.userId },
      include: {
        subscriptions: { include: { plan: { include: { product: true } } } },
      },
    });
    if (!profile) return res.redirect("/login");

    res.render("app/account", {
      title: "tacbr - Account",
      active: "account",
      profile,
      preferences: parsePreferences(profile.preferences),
    });
  } catch (error) {
    next(error);
  }
};

exports.terms = (req, res) => {
  res.render("legal", {
    title: "tacbr - Terms of Service",
    active: "",
    kind: "terms",
  });
};

exports.privacy = (req, res) => {
  res.render("legal", {
    title: "tacbr - Privacy Policy",
    active: "",
    kind: "privacy",
  });
};
