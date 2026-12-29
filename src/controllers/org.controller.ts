import { Request, Response, NextFunction } from "express";
import * as orgService from "../services/org.service.js";
import { getUserQueryData } from "../services/user.service.js";
import { AppError } from "../Errors/App.error.js";
import type * as types from "../types/org.types.js";

export const createOrganization = async (
  req: Request<{}, {}, types.createOrganizationSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { name, email, password, orgName } = req.body;

  try {
    await orgService.createOrganization(name, email, password, orgName);

    return res.status(200).json({
      message: "account created successfully",
    });
  } catch (error) {
    next(error);
  }
};

export const createOrgInvitation = async (
  req: Request<{}, {}, types.createOrgInvitationSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { email, role } = req.body;

  try {
    await orgService.createOrgInvitation(
      email,
      req.user!.tenantId!,
      req.user!.id,
      role,
    );

    return res.status(200).json({
      message: `${email} is invited to your organization`,
    });
  } catch (error) {
    next(error);
  }
};

export const orgInvitationAccept = async (
  req: Request<{}, {}, types.orgInvitationAcceptSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { tokenHash } = req.body;

  try {
    const membership = await orgService.orgInvitationAccept(
      req.user!.id,
      req.user!.email,
      tokenHash,
    );

    return res.status(201).json({
      message: "invitation accepted",
      membership,
    });
  } catch (error) {
    next(error);
  }
};

export const resendOrgInvitation = async (
  req: Request<{}, {}, types.resendOrgInvitationSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { invitationId } = req.body;

  try {
    const invitation = await orgService.resendOrgInvitation(
      invitationId,
      req.user!.tenantId!,
      req.user!.id,
    );

    return res.status(200).json({
      message: "Invitation resent successfully",
      invitation,
    });
  } catch (error) {
    next(error);
  }
};

export const updateOrgMemberRole = async (
  req: Request<{}, {}, types.updateOrgMemberRoleSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { memberId, role } = req.body;

  try {
    await orgService.updateOrgMemberRole(
      memberId,
      role,
      req.user!.tenantId!,
      req.user!.id,
    );

    return res.status(200).json({
      message: "member role updated successfully",
    });
  } catch (error) {
    next(error);
  }
};

export const deleteOrgMemberRole = async (
  req: Request<{}, {}, types.deleteOrgMemberRoleSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { memberId } = req.body;

  try {
    await orgService.deleteOrgMemberRole(
      memberId,
      req.user!.tenantId!,
      req.user!.id,
    );

    return res.status(200).json({
      message: "member deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

export const getQueryData = async (
  req: Request<{}, {}, {}, types.getQueryDataSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const q = req.query.q?.toString();
    const tenantId = req.user!.tenantId;
    const userEmail = req.user!.email;
    const userId = req.user!.id;

    if (!q) {
      throw new AppError("query is required", 400);
    }

    const result = tenantId
      ? await orgService.getOrgQueryData(q, tenantId)
      : await getUserQueryData(q, userId,userEmail);

    return res.status(200).json({
      result,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrgDashOverview = async (
  req: Request<types.getOrgDashOverviewSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { orgId } = req.params;
    const tenantId = req.user!.tenantId;

    if (orgId !== tenantId) {
      throw new AppError("switch to the correct tenant", 403);
    }

    const { stats, interviews } = await orgService.getOrgDashOverview(tenantId);

    return res.status(200).json({
      stats,
      interviews,
    });
  } catch (error) {
    next(error);
  }
};

export const getCandidateInfo = async (
  req: Request<types.getCandidateInfoSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;

    const candidate = await orgService.getCandidateInfo(id, req.user!.tenantId!);

    return res.status(200).json({
      candidate,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrgInvitations = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const invitations = await orgService.getOrgInvitations(
      req.user!.id,
      req.user!.tenantId!,
    );

    return res.status(200).json({
      invitations,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrgMembers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const members = await orgService.getOrgMembers(
      req.user!.tenantId!,
      req.user!.id,
    );

    return res.status(200).json({
      members,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrgCandidates = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const candidates = await orgService.getOrgCandidates(req.user!.tenantId!);

    return res.status(200).json({
      candidates,
    });
  } catch (error) {
    next(error);
  }
};