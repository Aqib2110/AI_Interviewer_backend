import { Request, Response, NextFunction, CookieOptions } from "express";
import {
  loginService,
  logoutService,
  refreshTokenService,
} from "../services/auth.service.js";
import { AppError } from "../Errors/App.error.js";
import type { loginSchema } from "../types/auth.types.js";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/",
};

const refreshCookieOptions: CookieOptions = {
  ...cookieOptions,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const login = async (
  req: Request<{}, {}, loginSchema>,
  res: Response,
  next: NextFunction
) => {
  try {
    const { email, password } = req.body;

    const { accessToken, refreshToken, user } = await loginService(email, password);

    res.cookie("refreshToken", refreshToken, refreshCookieOptions);

    return res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        token: accessToken,
      },
      organizations: user.memberships,
      context: user.session?.currentTenantId,
      message: "User logged in successfully",
    });
  } catch (error) {
    next(error);
  }
};

const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await logoutService(req.user!.id);

    res.clearCookie("refreshToken", cookieOptions);

    return res.status(200).json({
      message: "logged out successfully",
    });
  } catch (error) {
    next(error);
  }
};

const refresh = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const refreshToken: string | undefined = req.cookies?.refreshToken;

    if (!refreshToken) {
      throw new AppError("Refresh token is required", 401);
    }

    const { accessToken, newRefreshToken } = await refreshTokenService(refreshToken);

    res.cookie("refreshToken", newRefreshToken, refreshCookieOptions);

    return res.status(200).json({
      message: "Access token refreshed",
      token: accessToken,
    });
  } catch (error) {
    next(error);
  }
};

export const authController = { login, logout, refresh };