import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import { initDatabase } from "./db";
import { createRequestsRouter } from "./routes/requests";

initDatabase();

const app = express();
app.use(cors());
app.use(express.json({ limit: "5mb" }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PATCH"],
  },
});

app.get("/", (_req, res) => {
  res.json({
    app: "HemoSync AI - Blood Request Server",
    status: "Running",
    endpoints: ["/api/health", "/api/requests", "/api/settings"],
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "HemoSync AI - Blood Request Server",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/requests", createRequestsRouter(io));


io.on("connection", (socket) => {
  console.log(`[LAN Sync] Client connected: ${socket.id}`);
  socket.on("disconnect", () => {
    console.log(`[LAN Sync] Client disconnected: ${socket.id}`);
  });
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`HemoSync AI server running at http://localhost:${PORT}`);
});
