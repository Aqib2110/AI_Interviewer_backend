import type { z } from "zod";
import type * as schemas from "../schemas/org.schema.js";

export type createOrganizationSchema = z.infer<typeof schemas.createOrganizationSchema>;

export type createOrgInvitationSchema = z.infer<typeof schemas.createOrgInvitationSchema>;

export type resendOrgInvitationSchema = z.infer<typeof schemas.resendOrgInvitationSchema>;

export type orgInvitationAcceptSchema = z.infer<typeof schemas.orgInvitationAcceptSchema>;

export type updateOrgMemberRoleSchema = z.infer<typeof schemas.updateOrgMemberRoleSchema>;

export type deleteOrgMemberRoleSchema = z.infer<typeof schemas.deleteOrgMemberRoleSchema>;

export type getQueryDataSchema = z.infer<typeof schemas.getQueryDataSchema>;

export type getOrgDashOverviewSchema = z.infer<typeof schemas.getOrgDashOverviewSchema>;

export type getCandidateInfoSchema = z.infer<typeof schemas.getCandidateInfoSchema>;
