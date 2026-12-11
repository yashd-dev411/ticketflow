import { DatabaseSync } from "node:sqlite";
import { createApp } from "./app.js";
import { migrate } from "./db.js";
import { seedAdmin } from "./services/authService.js";

const PORT = Number(process.env.PORT ?? 3001);
const DB_PATH = process.env.DB_PATH ?? "ticketflow.sqlite";

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");
migrate(db);
seedAdmin(db);

const app = createApp(db);
app.listen(PORT, () => {
  console.log(`TicketFlow API listening on http://localhost:${PORT}`);
});
