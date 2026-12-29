import { z } from "zod";

const requiredString = z.string().trim().min(1);

export const createOrganizationSchema = z.object({
  name: requiredString,
  email: z.string().trim().email(),
  password: z.string().min(1),
  orgName: requiredString,
});

export const createOrgInvitationSchema = z.object({
  email: z.string().trim().email(),
  role: requiredString,
});

export const resendOrgInvitationSchema = z.object({
  invitationId: requiredString,
});

export const orgInvitationAcceptSchema = z.object({
  tokenHash: requiredString,
});

export const updateOrgMemberRoleSchema = z.object({
  memberId: z.number().int().positive(),
  role: requiredString,
});

export const deleteOrgMemberRoleSchema = z.object({
  memberId: z.number().int().positive()
});

export const getQueryDataSchema = z.object({
  q: requiredString,
});

export const getOrgDashOverviewSchema = z.object({
  orgId: requiredString,
});

export const getCandidateInfoSchema = z.object({
  id: requiredString,
});

export const getOrgInvitationsSchema = z.object({
  id: requiredString,
  tenantId: requiredString,
});



