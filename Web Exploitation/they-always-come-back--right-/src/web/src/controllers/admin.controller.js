const prisma = require("../config/database");
const AppError = require("../utils/error.utils");
const crypto = require("crypto");

const csrfTokens = new Map();

async function loadOverviewData() {
  const [totalUsers, activeSubscriptions, openTickets, recentTickets] =
    await Promise.all([
      prisma.user.count(),
      prisma.subscription.count(),
      prisma.supportTicket.count({
        where: { status: { in: ["PENDING", "IN_REVIEW"] } },
      }),
      prisma.supportTicket.findMany({
        where: { status: { in: ["PENDING", "IN_REVIEW"] } },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          title: true,
          priority: true,
          status: true,
          createdAt: true,
          user: { select: { name: true, email: true } },
        },
      }),
    ]);
  return {
    overview: {
      totalUsers,
      activeSubscriptions,
      openTickets,
      timestamp: new Date().toISOString(),
    },
    recentTickets,
  };
}

exports.updateTicketStatus = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    const { status, adminNotes } = req.body;

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new AppError("Ticket not found", 404);
    }

    if (!["PENDING", "IN_REVIEW", "RESOLVED", "CLOSED"].includes(status)) {
      throw new AppError("Invalid ticket status", 400);
    }

    const ticket = await prisma.supportTicket.update({
      where: { id },
      data: {
        status,
        ...(adminNotes !== undefined && { adminNotes }),
        reviewedAt: new Date(),
      },
    });

    const csrfToken = crypto.randomBytes(32).toString("hex");
    const slots = (csrfTokens.get(req.user.userId) || []).filter(
      (slot) => slot.expiresAt >= Date.now(),
    );
    slots.push({
      token: csrfToken,
      expiresAt: Date.now() + 60000,
    });
    csrfTokens.set(req.user.userId, slots.slice(-5));

    res.status(200).json({
      success: true,
      message: "Ticket updated successfully",
      data: ticket,
      _meta: { csrf: csrfToken },
    });
  } catch (error) {
    next(error);
  }
};

exports.listTickets = async (req, res, next) => {
  try {
    const tickets = await prisma.supportTicket.findMany({
      where: { status: { in: ["PENDING", "IN_REVIEW"] } },
      include: {
        user: {
          select: { id: true, name: true, email: true, preferences: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, data: tickets });
  } catch (error) {
    next(error);
  }
};

exports.getOverview = async (req, res, next) => {
  try {
    const data = await loadOverviewData();

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const providedToken = req.headers["x-csrf-token"];
    if (!providedToken) {
      throw new AppError("CSRF token required", 403);
    }

    const storedTokens = csrfTokens.get(req.user.userId) || [];
    if (!storedTokens.length) {
      throw new AppError("CSRF token required", 403);
    }

    const activeTokens = storedTokens.filter(
      (slot) => slot.expiresAt >= Date.now(),
    );
    csrfTokens.set(req.user.userId, activeTokens);
    if (!activeTokens.some((slot) => providedToken === slot.token)) {
      throw new AppError("Invalid CSRF token", 403);
    }

    const adminSecret = await prisma.secretFlag.findUnique({
      where: { adminId: req.user.userId },
    });
    if (!adminSecret) {
      throw new AppError("Flag not found", 404);
    }

    const { overview, recentTickets } = await loadOverviewData();

    res.status(200).json({
      success: true,
      message: "Statistics retrieved successfully",
      data: {
        flag: adminSecret.flag,
        overview,
        recentTickets,
      },
    });
  } catch (error) {
    next(error);
  }
};
