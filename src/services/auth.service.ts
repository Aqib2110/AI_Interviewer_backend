import { db } from "../prisma/db.js";
import { AppError } from "../Errors/App.error.js";
import { generateAccessToken, generateRefreshToken } from "../lib/tokens.js";
import jwt from "jsonwebtoken";
import redis from "../lib/redis.js";
import bcrypt from "bcrypt";

export const loginService = async (email: string, password: string) => {
const user = await db.orm.public.User.where({ email })
  .include("session")
  .include("memberships", (membership) =>
    membership.include("organization")
  )
  .first();

  if (!user) {
    throw new AppError("User not found", 404);
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    throw new AppError("Incorrect email or password", 401);
  }

  const refreshToken = generateRefreshToken({
    id: user.id,
    name: user.name,
    email: user.email,
  });

  const session = user.session
    ? await db.orm.public.Session.where({ id: user.session.id }).update({
        refreshToken,
      })
    : await db.orm.public.Session.create({
        userId: user.id,
        refreshToken,
      });

  const accessToken = generateAccessToken({
    id: user.id,
    sessionId: session?.id,
    name: user.name,
    email: user.email,
  });

  const userProfile = {
    id:user.id,
    name:user.name,
    email:user.email,
    session:user.session,
    memberships:user.memberships
  }

  return { accessToken, refreshToken, user:userProfile };
};

export const logoutService = async (userId: number) => {
const session = await db.orm.public.Session.where({
    userId,
  }).delete();

  await redis.del(`session:${session?.id}`);
};

export const refreshTokenService = async (refreshToken: string) => {
  let payload: {
    id: string;
    name: string;
    email: string;
  };

  try {
    payload = jwt.verify(
      refreshToken,
      process.env.JWT_REFRESH_SECRET!
    ) as typeof payload;
  } catch {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  const session = await db.orm.public.Session.where({
    userId: Number(payload.id),
    refreshToken,
  }).first();

  if (!session) {
    throw new AppError("Session has been revoked", 401);
  }

  const newAccessToken = generateAccessToken({
    id: payload.id,
    sessionId: session.id,
    name: payload.name,
    email: payload.email,
  });

  const newRefreshToken = generateRefreshToken({
    id: payload.id,
    name: payload.name,
    email: payload.email,
  });

  await db.orm.public.Session.where({
    id:session.id,
  }).update({
    refreshToken:newRefreshToken
  });

  return {
    accessToken: newAccessToken,
    newRefreshToken: newRefreshToken,
  };
};
