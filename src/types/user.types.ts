import type { z } from "zod";
import type * as schemas from "../schemas/user.schema.js";

export type createUserSchema = z.infer<typeof schemas.createUserSchema>;

export type uploadUserResumeSchema = z.infer<typeof schemas.uploadUserResumeSchema>;

export type switchContextSchema = z.infer<typeof schemas.switchContextSchema>;


export type getPublicReportSchema = z.infer<typeof schemas.getPublicReportSchema>;


export type getUserInvitationSchema = z.infer<typeof schemas.getUserInvitationSchema>;

export type readUserNotificationSchema = z.infer<typeof schemas.readUserNotificationSchema>;

