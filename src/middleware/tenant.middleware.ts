import { Request, Response, NextFunction } from "express";
import db from "../lib/prisma.js";
import redis from "../lib/redis.js";

export const isolateTenant = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const userId = req.user!.id;
const tenantId = req.headers["x-tenant-id"]?.toString();
  let tenant;
  if (!userId || !tenantId) {
    return res.status(401).json({
      message: "both userId and tenantId are required",
    });
  }

  try {
    const tenantFound = await redis.get(`tenant:${userId}:${tenantId}`);

    if (!tenantFound) {
      tenant = await db.orm.public.Membership.where({
        userId: userId,
        organizationId: tenantId,
      }).first();

      if (!tenant) {
        return res.status(401).json({
          message: "Unauthorized",
        });
      }

      await redis.set(
        `tenant:${tenant?.userId}:${tenant?.organizationId}`,
        JSON.stringify({
          userId: tenant.userId,
          organizationId: tenant.organizationId,
          role: tenant.role,
          createdAt: tenant.createdAt
        }),
        "PX",
        1000 * 60 * 60 * 24 * 7,
      );
    }

    req.user!.tenantId! = tenantFound
      ? JSON.parse(tenantFound).organizationId
      : tenant?.organizationId;

    req.user!.membershipCreatedAt! = tenantFound
      ? JSON.parse(tenantFound).createdAt
      : tenant?.createdAt;

    req.user!.role! = tenantFound
      ? JSON.parse(tenantFound).role
      : tenant?.role;
      next();
  } catch (error) {
    next(error);
  }
};
