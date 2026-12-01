
import { S3ServiceException } from "@aws-sdk/client-s3";
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import multer from "multer";
import { AppError } from "../Errors/App.error.js";

const getErrorCodes = (err: any) => {
  const errors = [err, err?.cause, err?.originalError];

  return {
    codes: errors.map((e) => e?.code).filter(Boolean),
    sqlStates: errors.map((e) => e?.sqlState).filter(Boolean),
    kinds: errors.map((e) => e?.kind).filter(Boolean),
  };
};

export const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error("Global Error:", err);

  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode || 500).json({
      message: err.message || "Internal server error.",
    });
  }

  if (err instanceof jwt.TokenExpiredError) {
    return res.status(401).json({
      message: "Token has expired.",
    });
  }

  if (err instanceof jwt.JsonWebTokenError) {
    return res.status(401).json({
      message: "Invalid token.",
    });
  }

  if (err instanceof jwt.NotBeforeError) {
    return res.status(401).json({
      message: "Token is not active yet.",
    });
  }

  if (err instanceof S3ServiceException) {
    const status = err.$metadata?.httpStatusCode;

    return res.status(
      status && status >= 400 && status < 600 ? status : 500
    ).json({
      message: "Storage operation failed.",
    });
  }

  if (err instanceof multer.MulterError) {
    const messages: Record<string, string> = {
      LIMIT_FILE_SIZE: "File size exceeds the allowed limit.",
      LIMIT_FILE_COUNT: "Too many files uploaded.",
      LIMIT_FIELD_COUNT: "Too many form fields.",
      LIMIT_FIELD_KEY: "Form field name is too long.",
      LIMIT_FIELD_VALUE: "Form field value is too long.",
      LIMIT_PART_COUNT: "Too many multipart sections.",
      LIMIT_UNEXPECTED_FILE: "Unexpected file uploaded.",
    };

    return res.status(400).json({
      message: messages[err.code] || "File upload failed.",
    });
  }

 if (
  err instanceof SyntaxError &&
  (err as SyntaxError & { status?: number }).status === 400
) {
    return res.status(400).json({
      message: "Invalid JSON request body.",
    });
  }

  if (
    err?.type === "entity.too.large" ||
    err?.status === 413
  ) {
    return res.status(413).json({
      message: "Request payload is too large.",
    });
  }

  if (err?.name === "ZodError" || err?.name === "ValidationError") {
    return res.status(400).json({
      message: "Validation failed.",
      errors: err?.issues?.map((issue: any) => ({
        field: issue.path?.join("."),
        message: issue.message,
      })) ?? undefined,
    });
  }

  const { codes, sqlStates, kinds } = getErrorCodes(err);

  const hasCode = (...values: string[]) =>
    codes.some((code) => values.includes(code));

  const hasSqlState = (...values: string[]) =>
    sqlStates.some((code) => values.includes(code));

  if (
    hasCode("ORM.UNIQUE_CONSTRAINT") ||
    hasSqlState("23505")
  ) {
    return res.status(409).json({
      message: "A record with this value already exists.",
    });
  }

  if (
    hasCode("ORM.RECORD_NOT_FOUND") ||
    hasCode("RUNTIME.NO_ROWS")
  ) {
    return res.status(404).json({
      message: "The requested record was not found.",
    });
  }

  if (
    hasCode("ORM.FOREIGN_KEY_CONSTRAINT") ||
    hasSqlState("23503")
  ) {
    return res.status(400).json({
      message: "A related record does not exist or cannot be deleted.",
    });
  }

  if (
    hasCode("ORM.NULL_CONSTRAINT") ||
    hasSqlState("23502")
  ) {
    return res.status(400).json({
      message: "A required field cannot be null.",
    });
  }

  if (
    hasSqlState("23514")
  ) {
    return res.status(400).json({
      message: "The provided data violates a database constraint.",
    });
  }

  if (
    hasSqlState("22P02", "22001", "22003") ||
    hasCode("ORM.INVALID_ARGUMENT", "RUNTIME.ENCODE_FAILED")
  ) {
    return res.status(400).json({
      message: "Invalid data provided.",
    });
  }

  if (
    hasCode("ORM.REQUIRED_RELATION_VIOLATION")
  ) {
    return res.status(400).json({
      message: "The operation violates a required relation.",
    });
  }

  if (
    hasCode("RUNTIME.ABORTED") ||
    hasSqlState("57014")
  ) {
    return res.status(408).json({
      message: "The database operation was cancelled or timed out.",
    });
  }

  if (
    hasSqlState("40001", "40P01")
  ) {
    return res.status(409).json({
      message: "A database conflict occurred. Please try again.",
    });
  }

  if (
    hasCode("DRIVER.NOT_CONNECTED", "DRIVER.CONNECTION_FAILED",
      "DRIVER.CONNECTION_TIMEOUT") ||
    codes.some((code) =>
      ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND"].includes(code)
    ) ||
    hasSqlState("08000", "08003", "08006", "08001")
  ) {
    return res.status(503).json({
      message: "A required service is temporarily unavailable.",
    });
  }

  if (
    hasCode("RUNTIME.BINDING_INVALID", "RUNTIME.BINDING_MISSING")
  ) {
    return res.status(500).json({
      message: "Internal database configuration error.",
    });
  }

  if (
    hasCode(
      "ORM.DECODE_FAILED",
      "RUNTIME.DECODE_FAILED",
      "RUNTIME.ENCODE_FAILED",
      "DRIVER.QUERY_FAILED",
      "DRIVER.TRANSACTION_FAILED"
    ) ||
    kinds.includes("sql_query")
  ) {
    return res.status(500).json({
      message: "A database operation failed.",
    });
  }

  if (err?.name === "AbortError") {
    return res.status(408).json({
      message: "The operation was cancelled.",
    });
  }

  const status =
    err?.statusCode ??
    err?.status ??
    err?.response?.status;

  if (status === 429) {
    return res.status(429).json({
      message: "Too many requests. Please try again later.",
    });
  }

  if (status === 401 || status === 403) {
    return res.status(status).json({
      message: "The requested operation is not authorized.",
    });
  }

  if (status === 404) {
    return res.status(404).json({
      message: "The requested resource was not found.",
    });
  }

  if (status === 400) {
    return res.status(400).json({
      message: "Invalid request.",
    });
  }

  if (status === 503 || status === 502 || status === 504) {
    return res.status(status).json({
      message: "A required service is temporarily unavailable.",
    });
  }

  return res.status(
    status >= 400 && status < 500 ? status : 500
  ).json({
    message:
      status >= 400 && status < 500
        ? err?.message || "Invalid request."
        : "Internal server error.",
  });
};
