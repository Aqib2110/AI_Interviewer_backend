import { AppError } from "../Errors/App.error.js";

export const interviewRemainingTime = (interview: {
  expiresAt?: { epochMilliseconds: number } | null;
}) => {
  if (!interview.expiresAt) {
    throw new AppError("Interview has no expiry time", 409);
  }

  const remainingMs = interview.expiresAt.epochMilliseconds - Date.now();

  if (remainingMs <= 0) {
    throw new AppError("Interview time has expired", 403);
  }

  return remainingMs;
};