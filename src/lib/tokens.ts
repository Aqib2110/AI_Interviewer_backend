import jwt from "jsonwebtoken";

export const generateRefreshToken = (payload: any) => {
  return jwt.sign(
    payload,
    process.env.JWT_REFRESH_SECRET as string,
    { expiresIn: "7d" }
  );
};

export const generateAccessToken = (payload: any) => {
  return jwt.sign(
    payload,
    process.env.JWT_ACCESS_SECRET as string,
    { expiresIn: "15m" }
  );
};