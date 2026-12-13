import { db } from "../prisma/db.js";
import { ResumeQueue } from "../lib/queue.js";
import { getSignedUrlFromS3, uploadFileToS3 } from "../lib/s3.js";
import { AppError } from "../Errors/App.error.js";
import redis from "../lib/redis.js";
import bcrypt from "bcrypt";
import { or,and } from "@prisma/orm-postgres/orm-client";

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

  const resume = await db.orm.public.Resume.create({
    userId: userId,
    fileUrl: `${process.env.R2_ENDPOINT}/${key}`,
    fileKey: key,
    status: "PENDING",
  });

  await ResumeQueue.add("process_Resume", {
    resumeId: resume.id,
    userId: userId,
    fileKey: key,
    fileType: mimetype,
    fileName:fileName
  }, {
    attempts: 5,
    backoff: {
      type: "exponential",
      delay: 2000,
    }
  });

  return resume;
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

  await redis.del(`session:${session.id}`);

  return session;
};

export const getDashboardData = async (userId: number) => {
  return await db.orm.public.User.where({
    id: userId,
  })
  .select("id","name","email","createdAt")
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
): Promise<UserDashOverview> => {
  const stats = await db.orm.public.Interview.where({
    createdBy: userId,
  }).aggregate((agg) => ({
    total: agg.count(),
    avgScore: agg.avg("score"),
  }));

  const interviews = await db.orm.public.Interview.where({
    createdBy: userId,
  }).all();

  const resume = await db.orm.public.Resume.where({
    userId,
  })
  .select("candidateId","createdAt","id","resume","status","userId")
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



export const getUserQueryData = async (q: string, userId: number) => {
  const interviews = await db.orm.public.Interview
    .where({ createdBy: userId })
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
  tenantId?: string
) => {
  const notifications = db.orm.public.Notification
    .where((n) =>
      tenantId
        ? n.tenantId.eq(tenantId)
        : or(
          n.targetUserId.eq(userId),
          n.actorId.eq(userId)
        )
    )
    .where((n) =>
      n.reads.none((r) => r.userId.eq(userId))
    )
    .orderBy((n) => n.createdAt.desc());

  return notifications.all();
};





export const readUserNotification = async (
  userId: number,
  notificationIds: string[],
  tenantId: string | null,
) => {
  if (!notificationIds.length) return [];

const notifications = await db.orm.public.Notification
  .where((n) => n.id.in(notificationIds))
  .select("id","targetUserId","tenantId")
  .all();

  const validIds = notifications
    .filter(
      (n) =>
        n.targetUserId === userId ||
        (n.targetUserId === null && n.tenantId === tenantId && !!tenantId)
    )
    .map((n) => n.id);

  if (!validIds.length) return [];

  return db.orm.public.NotificationRead.createAll(
    validIds.map((notificationId) => ({
      notificationId,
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
