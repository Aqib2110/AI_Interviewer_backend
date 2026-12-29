import { Router} from 'express';
import { sessionContext } from '../middleware/session.middleware.js';
import { authMiddlware } from '../middleware/auth.middleware.js';
import multer from "multer";
import * as userController from '../controllers/user.controller.js';
import * as schemas from "../schemas/user.schema.js";
import { validate } from '../middleware/validate.middleware.js';
import { getQueryData } from '../controllers/org.controller.js';
import {getQueryDataSchema} from '../schemas/org.schema.js';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

export const userRouter = Router();

userRouter.post("/auth/user/signup",
   validate(schemas.createUserSchema),
   userController.createUser );

userRouter.get("/overview",
  authMiddlware,
  sessionContext, 
  userController.getDashboardData);

userRouter.post(
  "/user/resume/upload",
  authMiddlware,
  sessionContext,
  upload.single("file"),
  validate(schemas.uploadUserResumeSchema,"file"),
  userController.uploadUserResume,
);

userRouter.get("/user/organizations",authMiddlware,
   userController.getUserOrganizations)

userRouter.get("/user/resume",authMiddlware,sessionContext,
   userController.getUserResume)

userRouter.post(
  "/user/context/switch",
  authMiddlware,
  validate(schemas.switchContextSchema),
  userController.switchContext
);

userRouter.get(
  "/user/dashboard/overview",
  authMiddlware,
  sessionContext,
  userController.getUserDashOverview,
);

userRouter.get(
  "/user/invitations",
  authMiddlware,
  userController.getUserInvitations
);

userRouter.get("/user/search",
   authMiddlware,
  sessionContext,
  validate(getQueryDataSchema, "query"),
  getQueryData
)


userRouter.get(
  "/user/notifications",
  authMiddlware,
  sessionContext,
  userController.getUserNotifications,
);

userRouter.post(
  "/user/notification",
  authMiddlware,
  sessionContext,
  validate(schemas.readUserNotificationSchema),
  userController.readUserNotification
);

userRouter.get(
  "/user/invitation/:token",
  authMiddlware,
  validate(schemas.getUserInvitationSchema, "params"),
  userController.getUserInvitation,
);


userRouter.get(
  "/public/reports/:token",
  validate(schemas.getPublicReportSchema, "params"),
  userController.getPublicReport,
);


userRouter.get(
  "/public/interviewInfo/:token",
  validate(schemas.getPublicReportSchema, "params"),
  userController.getPublicReport
);







