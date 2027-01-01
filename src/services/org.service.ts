import { db } from "../prisma/db.js";
import { randomBytes } from "crypto";
import { emailQueue } from "../lib/queue.js";
import { AppError } from "../Errors/App.error.js";
import { and } from "@prisma/orm-postgres/orm-client";
import { or } from "@prisma/orm-postgres/orm-client";
import redis from "../lib/redis.js";
import bcrypt from "bcrypt";
import { getSignedUrlFromS3 } from "../lib/s3.js";

type OrgDashOverview = {
  stats: {
    total: number;
    avgScore: number | null;
  };
  interviews: unknown[];
};


export const createOrganization = async (
  name: string,
  email: string,
  password: string,
  orgName: string,
) => {
  return await db.transaction(async (tx: any) => {
    let user = await tx.orm.public.User.where({ email }).first();

    if (user) {
      const isPasswordValid = await bcrypt.compare(
        password,
        user.password,
      );

      if (!isPasswordValid) {
        throw new AppError("Invalid email or password", 401);
      }
    } else {
      const hashedPassword = await bcrypt.hash(password, 12);

      user = await tx.orm.public.User.create({
        name,
        email,
        password: hashedPassword,
      });
    }

    const existingOrg = await tx.orm.public.Organization.where({
      adminId: user.id,
    }).first();

    if (existingOrg) {
      throw new AppError("You have already created an organization.", 409);
    }

    const org = await tx.orm.public.Organization.create({
      name: orgName,
      adminId: user.id,
    });

    const membership = await tx.orm.public.Membership.create({
      userId: user.id,
      organizationId: org.id,
      role: "ADMIN",
    });

    return { org, membership };
  });
};


export const createOrgInvitation = async (
  email: string,
  orgId: string,
  userId: number,
  role: any,
) => {
  const tokenHash = randomBytes(16).toString("hex");

  const expiresAt = Temporal.Now.instant().add({
    hours: 24,
  });

  const { invitation } = await db.transaction(async (tx: any) => {
    const invitation = await tx.orm.public.OrgInvitation.create({
      email,
      organizationId: orgId,
      role,
      tokenHash,
      expiresAt,
      status: "PENDING",
      createdBy: userId,
    });

    await tx.orm.public.Notification.create({
      actorId: userId,
      tenantId: orgId,
      type: "INVITATION",
      message: `Invitation sent to ${email} to join organization`,
    });
    return { invitation };
  })

  await emailQueue.add("sendInvitationEmail", {
    email,
    tokenHash,
  }, {
    jobId: `invite-${invitation.id}`,
    attempts: 5,
    backoff: {
      type: "exponential",
      delay: 2000,
    }
  });
};

export const resendOrgInvitation = async (
  invitationId: string,
  orgId: string,
  userId: number,
) => {
  const invitation = await db.orm.public.OrgInvitation.where({
    id: invitationId,
    organizationId: orgId,
    createdBy: userId,
  }).first();

  if (!invitation) {
    throw new AppError("invitation not found", 404);
  }

  if (invitation.status === "ACCEPTED") {
    throw new AppError("invitation already accepted", 409);
  }

  const tokenHash = randomBytes(16).toString("hex");

  const expiresAt = Temporal.Now.instant().add({
    hours: 24,
  });

  const { updatedInvitation } = await db.transaction(async (tx: any) => {
    const updatedInvitation = await tx.orm.public.OrgInvitation.where({
      id: invitationId,
      tokenHash: invitation.tokenHash,
      expiresAt: invitation.expiresAt,
    }).update({
      tokenHash,
      expiresAt,
    });

    if (!updatedInvitation) {
      throw new AppError("Invitation was just updated, please refresh", 409);
    }

    await tx.orm.public.Notification.create({
      actorId: userId,
      tenantId: orgId,
      type: "INVITATION",
      message: `Invitation resent to ${updatedInvitation?.email} to join organization`,
    });

    return { updatedInvitation };
  })

  await emailQueue.add("sendInvitationEmail", {
    email: updatedInvitation.email,
    tokenHash,
  }, {
    jobId: `reinvite-${updatedInvitation.id}-${expiresAt.epochMilliseconds}`,
    attempts: 5,
    backoff: {
      type: "exponential",
      delay: 2000,
    }
  });

  return { ...updatedInvitation };
};

export const orgInvitationAccept = async (
  userId: number,
  email: string,
  tokenHash: string,
) => {
  const invitation = await db.orm.public.OrgInvitation.where({
    tokenHash,
    email,
  }).first();

  if (!invitation) {
    throw new AppError("invitation not found", 404);
  }

  const now = Temporal.Now.instant();

  if (Temporal.Instant.compare(now, invitation.expiresAt) > 0) {
    throw new AppError("invitation expired", 410);
  }

  if (invitation.status === "ACCEPTED") {
    throw new AppError("invitation already accepted", 409);
  }

  const result = await db.transaction(async (tx: any) => {
    const orgInvitation = await tx.orm.public.OrgInvitation
      .where({
        id: invitation.id,
        status: "PENDING",
        tokenHash: invitation.tokenHash
      })
      .include("organization")
      .update({
        status: "ACCEPTED"
      });

    if (!orgInvitation) {
      const current = await tx.orm.public.OrgInvitation
        .where({ id: invitation.id })
        .first();

      if (current?.status === "ACCEPTED") {
        throw new AppError("invitation already accepted", 409);
      }

      if (current && current.tokenHash !== invitation.tokenHash) {
        throw new AppError("This link is outdated. Please use the latest invitation email.", 409);
      }

      throw new AppError("invitation is no longer valid", 409);
    }

    const membership = await tx.orm.public.Membership
      .include("organization")
      .create({
        organizationId: invitation.organizationId,
        userId,
        role: invitation.role,
      });

    const session = await tx.orm.public.Session.where({
      userId,
    }).update({
      currentTenantId: invitation.organizationId,
    });

    await tx.orm.public.Notification.create({
      targetUserId: userId,
      actorId: orgInvitation.organization.adminId,
      tenantId: invitation.organizationId,
      type: "INVITATION",
      message: `${invitation.email} joined the organization`,
    });

    return { membership, session };
  });

  if (result.session?.id) {
    await redis.del(`session:${result.session.id}`).catch(console.error);
  }

  return result.membership;
};

export const updateOrgMemberRole = async (
  memberId: number,
  role: any,
  tenantId: string,
  userId: number
) => {
  const member = await db.transaction(async (tx: any) => {
    const organization = await tx.orm.public.Organization
      .where({ id: tenantId })
      .first();

    if (organization?.adminId === memberId) {
      throw new AppError("The admin's role cannot be changed", 403);
    }

    const updatedMembership = await tx.orm.public.Membership
      .where({
        userId: memberId,
        organizationId: tenantId,
      })
      .include("user")
      .update({
        role
      });

    if (!updatedMembership) {
      throw new AppError("Organization membership not found", 404);
    }

    const session = await tx.orm.public.Session.where({
      userId: memberId
    }).first();

    await tx.orm.public.Notification.create({
      targetUserId: memberId,
      actorId: userId,
      tenantId,
      type: "ROLE_UPDATE",
      message: `${updatedMembership.user?.name ?? "Member"}'s role has been updated to ${role}`,
    });

    return { updatedMembership, session };
  });


  await redis.del(`tenant:${member.updatedMembership.userId}:${member.updatedMembership.organizationId}`).catch(console.error);

  if (member?.session?.id) {
    await redis.del(`session:${member.session.id}`).catch(console.error);
  }

  return member?.updatedMembership;
};



export const deleteOrgMemberRole = async (
  memberId: number,
  orgId: string,
  userId: number,
) => {
  const result = await db.transaction(async (tx: any) => {
    const organization = await tx.orm.public.Organization
      .where({ id: orgId })
      .first();

    if (!organization) {
      throw new AppError("Organization not found", 404);
    }

    if (organization.adminId === memberId) {
      throw new AppError("The organization admin cannot be removed", 403);
    }
    const user = await tx.orm.public.User.where({
      id: memberId,
    }).first();

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const member = await tx.orm.public.Membership.where({
      userId: memberId,
      organizationId: orgId,
    }).delete();

    if (!member) {
      throw new AppError("Organization member doesn't exist", 404);
    }

    const session = await tx.orm.public.Session.where({
      userId: memberId,
      currentTenantId: orgId
    }).update({
      currentTenantId: null,
    });

    await tx.orm.public.OrgInvitation.where({
      email: user.email,
      organizationId: orgId,
      status: "PENDING",
    }).delete();

    await tx.orm.public.Notification.create({
      actorId: userId,
      targetUserId: memberId,
      tenantId: orgId,
      type: "MEMBER_REMOVED",
      message: `${user.name} has been removed from the organization`,
    });

    return {
      member,
      sessionId: session?.id,
    };
  });

  await redis.del(`tenant:${memberId}:${orgId}`).catch(console.error);

  if (result.sessionId) {
    await redis.del(`session:${result.sessionId}`).catch(console.error);
  }

  return result.member;
};


export const getOrgQueryData = async (q: string, tenantId: string) => {
  const interviews = await db.orm.public.Interview
    .where({ tenantId })
    .where((i) =>
      or(
        i.title.ilike(`%${q}%`),
        i.role.ilike(`%${q}%`),
        i.candidateEmail.ilike(`%${q}%`),
        i.compName.ilike(`%${q}%`)
      )
    )
    .all();

  const candidates = await db.orm.public.Candidate
    .where({ organizationId: tenantId })
    .where((i) =>
      or(
        i.name.ilike(`%${q}%`),
        i.email.ilike(`%${q}%`)
      )
    )
    .all();

  return { interviews, candidates }
}


export const getCandidateInfo = async (id: string, tenantId: string) => {
  const interviews = await db.orm.public.Interview
    .where((iv) =>
      and(
        iv.tenantId.eq(tenantId),
        iv.interviewcandidate.some({ id }),
      ),
    )
    .include("interviewcandidate", (candidate) =>
      candidate.include("resume"),
    )
    .include("Report")
    .all();

  if (!interviews.length) {
    throw new AppError("Interview not found", 404);
  }

  return Promise.all(
    interviews.map(async (interview) => {
      const candidate = interview.interviewcandidate;
      const resumeKey = candidate?.resume?.fileKey;

      const fileUrl = resumeKey
        ? await getSignedUrlFromS3(resumeKey)
        : null;

      return {
        ...interview,
        interviewcandidate: candidate
          ? {
            ...candidate,
            resume: candidate.resume
              ? {
                ...candidate.resume,
                fileUrl,
                fileKey: null,
              }
              : null,
          }
          : null,
      };
    }),
  );
};


export const getOrgInvitations = async (userId: number, tenantId: string) => {
  const invitations = await db.orm.public.Organization.where({
    id: tenantId,
    adminId: userId,
  })
    .include("invitations")
    .first();

  return invitations?.invitations;
};

export const getOrgMembers = async (tenantId: string, userId: number) => {
  return db.orm.public.Membership
    .where((m) => and(m.organizationId.eq(tenantId), m.userId.neq(userId)))
    .include("user", (user) => user.select("id", "email"))
    .all();

};

export const getOrgDashOverview = async (
  currtenantId: string,
): Promise<OrgDashOverview> => {
  const stats = await db.orm.public.Interview.where({
    tenantId: currtenantId,
  }).aggregate((agg) => ({
    total: agg.count(),
    avgScore: agg.avg("score"),
  }));

  const interviews = await db.orm.public.Interview.where({
    tenantId: currtenantId,
  })
    .include("interviewcandidate")
    .all();

  return { stats, interviews };
};

export const getOrgCandidates = async (tenantId: string) => {
  return await db.orm.public.Candidate.where({
    organizationId: tenantId,
  }).all();
};
