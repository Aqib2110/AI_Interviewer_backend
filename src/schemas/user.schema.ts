import { z } from "zod";

const requiredString = z.string().trim().min(1);

export const createUserSchema = z.object({
  name: requiredString,
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const uploadUserResumeSchema = z.object({
  mimetype: requiredString,
  originalname: requiredString,
  buffer: z.instanceof(Buffer),
});





export const switchContextSchema = z.object({
  tenantId: z.string().nullish(),
});



export const getPublicReportSchema = z.object({
  token: requiredString,
});



export const getUserInvitationSchema = z.object({
  token: requiredString,
});

export const readUserNotificationSchema = z.object({
  notificationIds: z.array(requiredString).min(1),
});



