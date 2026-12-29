import { Request, Response, NextFunction } from "express";

export type Role = "ADMIN" | "HR" | "VIEWER";

export const authorize = (...allowedRoles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const role = req.user?.role as Role | undefined;

    if (!role || !allowedRoles.includes(role)) {
      return res.status(403).json({
        message: "unauthorized",
      });
    }

    next();
  };
};