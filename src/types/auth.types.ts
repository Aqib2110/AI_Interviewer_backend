import type { z } from "zod";
import { Request } from "express";
import type * as schemas from "../schemas/auth.schema.js";

export type loginSchema = z.infer<typeof schemas.loginSchema>;


export interface AuthRequest<P = any, ResBody = any, ReqBody = any, Query = any>
  extends Request<P, ResBody, ReqBody, Query> {}