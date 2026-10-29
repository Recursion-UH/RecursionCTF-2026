require("dotenv").config();
const app = require("./app");
const prisma = require("./config/database");

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

const TICKET_TTL_MS = 2 * 60 * 1000;
setInterval(() => {
  prisma.supportTicket
    .deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - TICKET_TTL_MS) } },
    })
    .then(({ count }) => count && console.log(`Purged ${count} old ticket(s)`))
    .catch((error) =>
      console.error("Failed to purge old tickets:", error.message),
    );
}, 60 * 1000).unref();
