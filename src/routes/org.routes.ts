import { Router } from "express";
import { isolateTenant } from "../middleware/tenant.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { sessionContext } from "../middleware/session.middleware.js";
import { authMiddlware } from "../middleware/auth.middleware.js";
import {validate} from "../middleware/validate.middleware.js";
import * as orgController from "../controllers/org.controller.js";
import * as schemas from "../schemas/org.schema.js";
import { getUserNotifications, readUserNotification } from "../controllers/user.controller.js";
import { readUserNotificationSchema } from "../schemas/user.schema.js";

export const orgRouter = Router();

orgRouter.post("/auth/organization/signup", validate(schemas.createOrganizationSchema), orgController.createOrganization);

orgRouter.post(
  "/organization/invitation",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN"),
  validate(schemas.createOrgInvitationSchema),
  orgController.createOrgInvitation,
);

orgRouter.post(
  "/organization/invitation/resend",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN"),
  validate(schemas.resendOrgInvitationSchema),
  orgController.resendOrgInvitation,
);

orgRouter.post(
  "/organization/notification",
  authMiddlware,
  isolateTenant,
  sessionContext,
  validate(readUserNotificationSchema),
  readUserNotification,
);

orgRouter.post(
  "/organization/invitation/accept",
  authMiddlware,
  validate(schemas.orgInvitationAcceptSchema),
  orgController.orgInvitationAccept,
);

orgRouter.put(
  "/organization/member/role",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN"),
  validate(schemas.updateOrgMemberRoleSchema),
  orgController.updateOrgMemberRole,
);

orgRouter.delete(
  "/organization/member/role",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN"),
  validate(schemas.deleteOrgMemberRoleSchema),
  orgController.deleteOrgMemberRole,
);

orgRouter.get(
  "/organization/members",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN","HR"),
  orgController.getOrgMembers,
);

orgRouter.get(
  "/organization/notifications",
  authMiddlware,
  isolateTenant,
  sessionContext,
  getUserNotifications,
);


orgRouter.get(
  "/organization/invitations",
  authMiddlware,
  isolateTenant,
  sessionContext,
  authorize("ADMIN","HR"),
  orgController.getOrgInvitations,
);


orgRouter.get(
  "/organization/:orgId/dashboard/overview",
  authMiddlware,
  isolateTenant,
  sessionContext,
  validate(schemas.getOrgDashOverviewSchema, "params"),
  orgController.getOrgDashOverview,
);

orgRouter.get(
  "/organization/candidates",
  authMiddlware,
  isolateTenant,
  sessionContext,
  orgController.getOrgCandidates
);

orgRouter.get("/organization/candidate/:id",
   authMiddlware,
  isolateTenant,
  sessionContext,
  validate(schemas.getCandidateInfoSchema, "params"),
  orgController.getCandidateInfo
)


orgRouter.get("/organization/search",
   authMiddlware,
  isolateTenant,
  sessionContext,
  validate(schemas.getQueryDataSchema, "query"),
  orgController.getQueryData
)
