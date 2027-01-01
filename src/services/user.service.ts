import { db } from "../prisma/db.js";
import { ResumeQueue } from "../lib/queue.js";
import { getSignedUrlFromS3, uploadFileToS3, deleteFileFromS3 } from "../lib/s3.js";
import { AppError } from "../Errors/App.error.js";
import redis from "../lib/redis.js";
import bcrypt from "bcrypt";
import { or, and, not } from "@prisma/orm-postgres/orm-client";

type UserDashOverview = {
  stats: {
    total: number;
    avgScore: number | null;
  };
  interviews: unknown[];
  resume: {} | null;
};

export const createUser = async (
  name: string,
  email: string,
  password: string,
) => {
  const hashedPassword = await bcrypt.hash(password, 12);
  return await db.orm.public.User.create({
    name,
    email,
    password: hashedPassword,
  });
};

export const uploadUserResume = async (
  mimetype: any,
  fileName: string,
  buffer: Buffer,
  userId: number,
) => {
  const allowedTypes = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];

  if (!allowedTypes.includes(mimetype)) {
    throw new AppError("Only PDF and DOCX files are allowed", 400);
  }

  const key = `user/documents/${crypto.randomUUID()}-${fileName}`;
  await uploadFileToS3(key, buffer, mimetype);

  let resume;
  try {
    resume = await db.orm.public.Resume.create({
      userId,
      fileUrl: `${process.env.R2_ENDPOINT}/${key}`,
      fileKey: key,
      status: "PENDING",
    });

    await ResumeQueue.add(
      "process_Resume",
      { resumeId: resume.id, userId, fileKey: key, fileType: mimetype, fileName },
      {
        jobId: `process_resume_${resume.id}`,
        attempts: 5,
        backoff: { type: "exponential", delay: 2000 },
      }
    );

    return resume;
  } catch (error) {
    console.error("Resume upload failed", error);

    if (resume) {
      await db.orm.public.Resume.where({ id: resume.id }).delete().catch(console.error);
    }
    await deleteFileFromS3(key).catch(console.error);

    throw new AppError("Upload failed, please try again", 503);
  }
};


export const switchContext = async (
  userId: number,
  newOrgId?: string,
) => {
  if (newOrgId) {
    const membership = await db.orm.public.Membership.where({
      userId,
      organizationId: newOrgId,
    }).first();

    if (!membership) {
      throw new AppError("Membership not found", 404);
    }
  }

  const session = await db.orm.public.Session.where({
    userId,
  }).update({
    currentTenantId: newOrgId ?? null,
  });

  if (!session) {
    throw new AppError("Session not found", 404);
  }

  await redis.del(`session:${session.id}`).catch(console.error);

  return session;
};

export const getDashboardData = async (userId: number) => {
  return await db.orm.public.User.where({
    id: userId,
  })
    .select("id", "name", "email", "createdAt")
    .include("interviews")
    .include("createdInterviews")
    .first();
};

export const getUserResume = async (id: number) => {
  const resumes = await db.orm.public.Resume
    .where({ userId: id })
    .orderBy((r) => r.createdAt.asc())
    .all();

  return Promise.all(
    resumes.map(async ({ fileKey, ...resume }) => ({
      ...resume,
      fileUrl: fileKey
        ? await getSignedUrlFromS3(fileKey)
        : null,
    }))
  );
};

export const getUserOrganizations = async (userId: number) => {
  return await db.orm.public.Membership.where({
    userId,
  })
    .include("organization")
    .all();
};

export const getUserDashOverview = async (
  userId: number,
  userEmail: string
): Promise<UserDashOverview> => {
  const stats = await db.orm.public.Interview.where({
    createdBy: userId,
    candidateEmail: userEmail
  }).aggregate((agg) => ({
    total: agg.count(),
    avgScore: agg.avg("score"),
  }));

  const interviews = await db.orm.public.Interview.where({
    createdBy: userId,
    candidateEmail: userEmail
  }).all();

  const resume = await db.orm.public.Resume.where({
    userId,
  })
    .select("candidateId", "createdAt", "id", "resume", "status", "userId")
    .first();

  return { stats, interviews, resume };
};

export const getPublicReport = async (token: string) => {
  const interview = await db.orm.public.Interview.where({ slug: token })
    .select(
      "id",
      "title",
      "role",
      "compName",
      "score",
      "status",
      "skills",
      "createdAt",
      "tenantId",
      "endedAt",
    )
    .include("user", (user) => user.select("id", "name", "email"))
    .include("InterviewSegment")
    .include("interviewcandidate")
    .include("Message")
    .include("Report")
    .first();

  if (!interview) {
    throw new AppError("Interview not found", 404);
  }

  const videoUrls = await Promise.all(
    (interview.InterviewSegment ?? []).map(
      ({ videoKey }) =>
        videoKey ? getSignedUrlFromS3(videoKey) : null
    )
  );

  const InterviewSegment = (interview.InterviewSegment ?? []).map(
    ({ videoKey, ...segment }) => segment
  );

  return {
    ...interview,
    InterviewSegment,
    videoUrls,
  };
};

export const getUserInvitations = async (email: string) => {
  const currentTime = Temporal.Now.instant();

  const invitations = await db.orm.public.OrgInvitation.where({
    email,
    status: "PENDING",
  })
    .include("organization")
    .all();

  return invitations.filter(
    (invitation) =>
      Temporal.Instant.compare(invitation.expiresAt, currentTime) > 0,
  );
};



export const getUserQueryData = async (q: string, userId: number, userEmail: string) => {
  const interviews = await db.orm.public.Interview
    .where({ createdBy: userId, candidateEmail: userEmail })
    .where((i) =>
      or(
        i.title.ilike(`%${q}%`),
        i.role.ilike(`%${q}%`),
        i.compName.ilike(`%${q}%`)
      )
    )
    .all();

  return { interviews };
}

export const getUserNotifications = async (
  userId: number,
  tenantId?: string,
  membershipCreatedAt?: Date,
  limit = 20
) => {
  return db.orm.public.Notification
    .where((n) =>
      and(
        ...(tenantId
          ? [
            n.tenantId.eq(tenantId),
            n.createdAt.gte(membershipCreatedAt!),
            or(n.actorId.isNull(), not(n.actorId.eq(userId))),
            or(n.targetUserId.isNull(), not(n.targetUserId.eq(userId))),
          ]
          : [
            n.tenantId.isNull(),
            n.targetUserId.eq(userId),
          ]),

        n.reads.none((r) => r.userId.eq(userId))
      )
    )
    .orderBy((n) => n.createdAt.desc())
    .limit(limit)
    .all();
};

export const readUserNotification = async (
  userId: number,
  notificationIds: string[],
  tenantId: string | null,
  membershipCreatedAt?: Date
) => {
  const ids = [...new Set(notificationIds)];
  if (!ids.length) return [];

  const notifications = await db.orm.public.Notification
    .where((n) =>
      and(
        n.id.in(ids),
        n.reads.none((r) => r.userId.eq(userId)),
        ...(tenantId
          ? [
            n.tenantId.eq(tenantId),
            n.createdAt.gte(membershipCreatedAt!),
            or(n.actorId.isNull(), not(n.actorId.eq(userId))),
            or(n.targetUserId.isNull(), not(n.targetUserId.eq(userId))),
          ]
          : [
            n.tenantId.isNull(),
            n.targetUserId.eq(userId),
          ])
      )
    )
    .select("id")
    .all();

  if (!notifications.length) return [];

  return db.orm.public.NotificationRead.createAll(
    notifications.map(({ id }) => ({
      notificationId: id,
      userId,
    })),
    {
      onConflict: "skip",
      conflictOn: ["notificationId", "userId"],
    }
  );
};


export const getUserInvitation = async (token: string) => {
  return await db.orm.public.OrgInvitation.where({
    tokenHash: token,
  })
    .include("organization")
    .first();
};
