import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authMiddlware } from '../middleware/auth.middleware.js';
import * as schemas from "../schemas/auth.schema.js";
import { validate } from '../middleware/validate.middleware.js';

export const auth = Router();

auth.post("/login",
    validate(schemas.loginSchema),
    authController.login);

auth.post("/logout",
    authMiddlware,
    authController.logout)

auth.post("/refresh",
    authController.refresh);