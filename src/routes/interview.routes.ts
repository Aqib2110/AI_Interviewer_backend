import { Router } from "express";
import { isolateTenant } from "../middleware/tenant.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { sessionContext } from "../middleware/session.middleware.js";
import { authMiddlware } from "../middleware/auth.middleware.js";
import {validate} from "../middleware/validate.middleware.js";
import * as interviewController from "../controllers/interview.controller.js";
import * as schemas from "../schemas/interview.schema.js"
import { upload } from "./user.routes.js";

export const interview = Router();

interview.post(
  "/organization/interview/session",
  validate(schemas.createOrgInterviewSessionSchema),
  interviewController.createOrgInterviewSession,
);

interview.post(
  "/user/interview/session",
  authMiddlware,
  sessionContext,
  validate(schemas.createUserInterviewSessionSchema),
  interviewController.createUserInterviewSession,
);

interview.post(
  "/organization/interview",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN", "HR"),
  validate(schemas.createOrgInterviewSchema),
  interviewController.createOrgInterview,
);

interview.get(
  "/organization/interviews",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN", "HR", "VIEWER"),
  interviewController.getOrgInterviews,
);

interview.get(
  "/organization/interview/:slug",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN", "HR", "VIEWER"),
  validate(schemas.getOrgInterviewDetailsSchema, "params"),
  interviewController.getOrgInterviewDetails,
);

interview.post(
  "/user/interview",
  authMiddlware,
  sessionContext,
  validate(schemas.createUserInterviewSchema),
  interviewController.createUserInterview,
);

interview.get(
  "/user/interviews",
  authMiddlware,
  sessionContext,
  interviewController.getUserInterviews,
);


interview.get(
  "/user/interview/:slug",
  authMiddlware,
  sessionContext,
  validate(schemas.getUserInterviewDetailsSchema, "params"),
  interviewController.getUserInterviewDetails,
);

interview.post(
  "/user/interview/message",
  authMiddlware,
  sessionContext,
  validate(schemas.createUserInterviewMsgSchema),
  interviewController.createUserInterviewMsg,
);

interview.post("/organization/interview/message", 
   validate(schemas.createOrgInterviewMsgSchema), interviewController.createOrgInterviewMsg);

interview.post("/organization/interview/candidate",
   upload.single("file"),
   validate(schemas.uploadedFileSchema,"file"),
   validate(schemas.createOrgCandidateSchema),
   interviewController.createOrgCandidate);


interview.post("/interview/upload/start",
  validate(schemas.createInterviewUploadSchema),
   interviewController.createInterviewUpload);

interview.post("/interview/video/sign-url",
   validate(schemas.getInterviewVideoSignedUrlsSchema),
   interviewController.getInterviewVideoSignedUrls);


interview.post("/interview/segments/:segmentId/complete", 
  validate(schemas.interviewSegmentParamsSchema, "params"),
  validate(schemas.interviewSegmentCompleteSchema),
 interviewController.interviewSegmentComplete);




interview.patch("/interview/:interviewId/session-resumption",
   validate(schemas.interviewParamsSchema, "params"),
   validate(schemas.createSessionResumptionUpdateSchema),
   interviewController.createSessionResumptionUpdate);



