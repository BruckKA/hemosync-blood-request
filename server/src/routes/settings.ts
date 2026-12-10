import { Router } from "express";
import type { Server } from "socket.io";
import { db } from "../db";

export function createSettingsRouter(io: Server): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const rows = db
      .prepare("SELECT key, value FROM hospital_settings")
      .all() as Array<{ key: string; value: string }>;

    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    res.json(settings);
  });

  router.patch("/", (req, res) => {
    const { hospital_name, daily_pickup_deadline } = req.body;
    const upsert = db.prepare(`
      INSERT INTO hospital_settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    if (typeof hospital_name === "string" && hospital_name.trim()) {
      upsert.run("hospital_name", hospital_name.trim());
    }
    if (typeof daily_pickup_deadline === "string" && daily_pickup_deadline.trim()) {
      upsert.run("daily_pickup_deadline", daily_pickup_deadline.trim());
    }

    const rows = db
      .prepare("SELECT key, value FROM hospital_settings")
      .all() as Array<{ key: string; value: string }>;

    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }

    io.emit("settings:updated", settings);
    res.json(settings);
  });

  return router;
}