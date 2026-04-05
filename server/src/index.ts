import "dotenv/config";
import express from "express";
import cors from "cors";
import todosRouter from "./routes/todos";
import aiRouter from "./routes/ai";
import { getDb } from "./db/database";

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: "http://localhost:5173" })); // Vite dev server
app.use(express.json());

// Initialize DB on startup (runs migrations)
getDb();

app.use("/api/todos", todosRouter);
app.use("/api/ai", aiRouter);

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
