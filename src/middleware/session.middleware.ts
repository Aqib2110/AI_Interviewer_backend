import { Request, Response, NextFunction } from "express";
import redis from "../lib/redis.js"
import db from "../lib/prisma.js"
export const sessionContext = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { sessionId, tenantId } = req.user!;
    const key = `session:${sessionId}`;
    const cached = await redis.get(key);

    let currentTenantId: string | null;

    if (cached) {
      currentTenantId = JSON.parse(cached).currentTenantId;
    } else {
      const session = await db.orm.public.Session.where({
        id: sessionId,
      }).first();
      if (!session) {
        return res.status(401).json({ message: "session not found" });
      }

      currentTenantId = session.currentTenantId;

      await redis.set(
        key,
        JSON.stringify({ currentTenantId }),
        "PX",
        1000 * 60 * 60 * 24 * 7,
      );
    }

    if ((tenantId ?? null) !== (currentTenantId ?? null)) {
      return res.status(403).json({
        message: currentTenantId
          ? "wrong context, please switch to the correct organization"
          : "personal context, switch to an organization",
      });
    }

    next();
  } catch (error) {
    next(error);
  }
};