import { Request, Response, NextFunction } from "express";
import { ZodType } from "zod";

export const validate = (
  schema: ZodType,
  source: "body" | "params" | "query" | "file" = "body",
) => {
  return (req: Request, res: Response, next: NextFunction) => {
const result = schema.safeParse(
  source === "file" ? req.file : req[source] ?? {}
);
    if (!result.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: result.error.issues,
      });
    }

    if (source === "file") {
      (req as any).file = result.data;
    }
    else {
      Object.defineProperty(req, source, {
        value: result.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }


    next();
  };
};