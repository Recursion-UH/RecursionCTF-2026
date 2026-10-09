const prisma = require("../config/database");
const AppError = require("../utils/error.utils");
const {
  parsePagination,
  formatPagination,
} = require("../utils/pagination.utils");

const CREATE_TICKET_CAP = 6;
const CREATE_TICKET_GLOBAL_CAP = 92;

exports.createTicket = async (req, res, next) => {
  try {
    const { title, description, priority } = req.body;

    const active = await prisma.supportTicket.findMany({
      where: {
        userId: req.user.userId,
        status: { in: ["PENDING", "IN_REVIEW"] },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (active.length >= CREATE_TICKET_CAP) {
      await prisma.supportTicket.deleteMany({
        where: {
          id: { in: active.slice(CREATE_TICKET_CAP - 1).map((t) => t.id) },
        },
      });
    }

    const overflow = await prisma.supportTicket.findMany({
      where: { status: { in: ["PENDING", "IN_REVIEW"] } },
      orderBy: { createdAt: "desc" },
      skip: CREATE_TICKET_GLOBAL_CAP - 1,
      select: { id: true },
    });
    if (overflow.length) {
      await prisma.supportTicket.deleteMany({
        where: { id: { in: overflow.map((t) => t.id) } },
      });
    }

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: req.user.userId,
        title,
        description,
        priority: priority || "MEDIUM",
      },
    });

    res.status(201).json({
      success: true,
      message: "Support ticket created successfully",
      data: ticket,
    });
  } catch (error) {
    next(error);
  }
};

exports.getMyTickets = async (req, res, next) => {
  try {
    const { page, limit, skip, sortBy, order } = parsePagination(req.query);
    const where = { userId: req.user.userId };

    const SORTABLE = ["createdAt", "updatedAt", "priority", "status", "title"];
    const orderBy = SORTABLE.includes(sortBy)
      ? { [sortBy]: order }
      : { createdAt: "desc" };

    const [tickets, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy,
      }),
      prisma.supportTicket.count({ where }),
    ]);

    const pagination = formatPagination(total, page, limit);

    res.status(200).json({
      success: true,
      data: tickets,
      pagination,
    });
  } catch (error) {
    next(error);
  }
};

exports.getTicket = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new AppError("Ticket not found", 404);
    }

    const ticket = await prisma.supportTicket.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, email: true, name: true },
        },
      },
    });

    if (!ticket) {
      throw new AppError("Ticket not found", 404);
    }

    if (ticket.userId !== req.user.userId && req.user.role !== "ADMIN") {
      throw new AppError("Forbidden", 403);
    }

    res.status(200).json({
      success: true,
      data: ticket,
    });
  } catch (error) {
    next(error);
  }
};
