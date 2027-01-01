import { db } from "../prisma/db.js";
import { InterviewQueue, ResumeQueue } from "../lib/queue.js";
import { AppError } from "../Errors/App.error.js";
import { randomBytes } from "crypto";
import redis from "../lib/redis.js";
import { geminiLiveSession } from "../lib/gemini.js";
import { getSignedUrlFromS3, multiPartCompleted, uploadFileToS3, deleteFileFromS3 } from "../lib/s3.js";
import { and } from "@prisma/orm-postgres/orm-client";
import { createMultipartUpload } from "../lib/s3.js";
import { EvalutionCriteria, experienceLevelTypes, interviewTypes } from '../controllers/interview.controller.js'
import { interviewRemainingTime } from "../lib/Time.js";
import type * as types from "../types/interview.types.js";
import { JsonValue } from "@prisma/orm-postgres/target/codec-types";
import { randomUUID } from "node:crypto";

export const createOrgInterviewSession = async (slug: string, recordingMode: string, mimeType: string, deviceType: string) => {
  const candidateInterview = await db.orm.public.Interview
    .where({ slug })
    .include("user")
    .include("interviewcandidate")
    .first();

  if (!candidateInterview) {
    throw new AppError("no interview found", 404);
  }

  if (!candidateInterview.skills?.length) {
    throw new AppError("skills are required", 400);
  }

  if (candidateInterview.status === "COMPELETED" || candidateInterview.endedAt) {
    throw new AppError("interview is already done", 403);
  }

  if (
    candidateInterview.expiresAt &&
    Date.now() >= candidateInterview.expiresAt.epochMilliseconds
  ) {
    throw new AppError("interview has expired", 403);
  }
  const UPLOAD_GRACE_MS = 60 * 1000;
  const now = Temporal.Now.instant();
  const durationMinutes = Math.min(
    15,
    Math.max(1, candidateInterview.durationMinutes || 8)
  );

  const expiresAt =
    candidateInterview.expiresAt ??
    now.add({ seconds: Math.round(durationMinutes * 60) });

  if (candidateInterview.status === "PENDING") {
    await db.transaction(async (tx: any) => {
      const interview = await tx.orm.public.Interview
        .where({
          id: candidateInterview.id,
          startedAt: null,
          status: "PENDING",
        })
        .update({
          status: "IN_PROGRESS",
          startedAt: now,
          expiresAt
        });

      if (!interview) {
        throw new AppError("interview is already in progress", 409);
      }

      await tx.orm.public.Notification.create({
        tenantId: candidateInterview.tenantId,
        actorId: interview.candidateId,
        targetUserId: interview.candidateId,
        type: "INTERVIEW_STARTED",
        message: `${candidateInterview.candidateEmail} has started the interview.`,
      });


    });
  }

  await InterviewQueue.add(
    "expire_interview",
    {
      interviewId: candidateInterview.id,
    },
    {
      jobId: `expire_interview_${candidateInterview.id}`,
      delay: Math.max(
        0,
        expiresAt.epochMilliseconds + UPLOAD_GRACE_MS - Date.now()
      ),
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
      removeOnComplete: {
        age: 60 * 60 * 24,
        count: 1000,
      },
      removeOnFail: {
        age: 60 * 60 * 24 * 7,
      },
    }
  );

  const sessionResumptionHandle =
    candidateInterview.sessionResumptionHandle ?? null;
  const remTime: number | null = candidateInterview.startedAt
    ? interviewRemainingTime(candidateInterview)
    : null;
  const evalutionCriteria: EvalutionCriteria[] =
    Array.isArray(candidateInterview?.evalutionCriteria)
      ? (candidateInterview.evalutionCriteria as EvalutionCriteria[])
      : [];
  const token = await geminiLiveSession(
    candidateInterview.description,
    candidateInterview.skills,
    durationMinutes,
    remTime,
    candidateInterview.interviewcandidate?.name,
    candidateInterview.interviewType,
    evalutionCriteria,
    candidateInterview.experienceLevel,
    sessionResumptionHandle
  );

  const videoKey = `interviews/${candidateInterview.id}/${randomUUID()}/recording.webm`;

  const segment = await db.orm.public.InterviewSegment.create({
    interviewId: candidateInterview.id,
    videoKey,
    recordingMode,
    mimeType,
    deviceType
  });

  const elapsedSeconds = candidateInterview.startedAt
    ? Math.max(
      0,
      Math.floor(
        (Date.now() - candidateInterview.startedAt.epochMilliseconds) / 1000
      )
    )
    : null;

  const interview_duration = durationMinutes;
  return { token, sessionResumptionHandle, elapsedSeconds, segmentId: segment.id, interview_duration };
};


export const interviewSegmentComplete = async (
  uploadId: string,
  segmentId: string,
  interviewId: string,
  slug: string
) => {
  const segment = await db.orm.public.InterviewSegment
    .where({ id: segmentId, interviewId, uploadId })
    .include("interview", (i) => i.where({ slug }))
    .first();

  if (!segment?.interview) {
    throw new AppError("interview segment not found", 404);
  }

  if (!segment.videoKey) {
    throw new AppError("Segment video key not found", 404);
  }

  await multiPartCompleted(segment.videoKey, uploadId);
};


export const createSessionResumptionUpdate = async (handle: string, interviewId: string, slug: string) => {
    const interviewRecord = await db.orm.public.Interview
      .where({
        id: interviewId,
        slug
      }).first();

    if (!interviewRecord) {
      throw new AppError("interview not found", 404);
    }

  const now = Date.now();

  if (
    interviewRecord.startedAt === null ||
    interviewRecord.endedAt !== null ||
    (interviewRecord.expiresAt !== null &&
      now >= interviewRecord.expiresAt)
  ) {
    throw new AppError("interview is not active", 409);
  }

  await db.orm.public.Interview.where({
    id: interviewId,
    slug
  }).update({
    sessionResumptionHandle: handle
  });
}

export const createUserInterviewSession = async (
  slug: string,
  userId: number,
  recordingMode: string,
  mimeType: string,
  deviceType: string
) => {
  const UPLOAD_GRACE_MS = 60 * 1000;
  const candidateInterview = await db.orm.public.Interview.where({
    slug: slug,
    createdBy: userId,
  }).include("user")
    .first();

  if (!candidateInterview) {
    throw new AppError("no interview found", 404);
  }

  if (!candidateInterview?.skills?.length) {
    throw new AppError("skills are required", 400);
  }

  if (candidateInterview.status === "COMPELETED" || candidateInterview.endedAt) {
    throw new AppError("interview is already done", 403);
  }

  if (
    candidateInterview.expiresAt &&
    Date.now() >= candidateInterview.expiresAt.epochMilliseconds
  ) {
    throw new AppError("interview has expired", 403);
  }
  const now = Temporal.Now.instant();
  const durationMinutes = Math.min(
    15,
    Math.max(1, candidateInterview.durationMinutes || 8)
  );
  const expiresAt = candidateInterview.expiresAt ?? now.add({ seconds: Math.round(durationMinutes * 60) });
  if (candidateInterview.status === "PENDING") {
    const interview = await db.orm.public.Interview.where({
      id: candidateInterview.id,
      status: "PENDING",
      startedAt: null
    }).update({
      status: "IN_PROGRESS",
      startedAt: now,
      expiresAt
    });

    if (!interview) {
      throw new AppError("interview is already in progress", 409)
    }
  }

  await InterviewQueue.add(
    "expire_interview",
    {
      interviewId: candidateInterview.id,
    },
    {
      jobId: `expire_interview_${candidateInterview.id}`,
      delay: Math.max(
        0,
        expiresAt.epochMilliseconds + UPLOAD_GRACE_MS - Date.now()
      ), attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
      removeOnComplete: {
        age: 60 * 60 * 24,
        count: 1000,
      },
      removeOnFail: {
        age: 60 * 60 * 24 * 7,
      },
    }
  );


  const sessionResumptionHandle =
    candidateInterview.sessionResumptionHandle ?? null;
  const remTime = candidateInterview.startedAt ? interviewRemainingTime(candidateInterview) : null;
  const evalutionCriteria: EvalutionCriteria[] =
    Array.isArray(candidateInterview?.evalutionCriteria)
      ? (candidateInterview.evalutionCriteria as EvalutionCriteria[])
      : [];
  const id = randomUUID();
  const videoKey = `interviews/${candidateInterview?.id}/${id}/recording.webm`;

  const token = await geminiLiveSession(
    candidateInterview?.description,
    candidateInterview?.skills,
    durationMinutes,
    remTime,
    candidateInterview?.user?.name,
    candidateInterview?.interviewType,
    evalutionCriteria,
    candidateInterview?.experienceLevel,
    sessionResumptionHandle,
    candidateInterview?.resumeFocus,
    candidateInterview?.resumeMode,
  );


  const segment = await db.orm.public.InterviewSegment.create({
    interviewId: candidateInterview.id,
    videoKey,
    recordingMode,
    mimeType,
    deviceType
  });

  const elapsedSeconds = candidateInterview.startedAt
    ? Math.max(
      0,
      Math.floor(
        (Date.now() - candidateInterview.startedAt.epochMilliseconds) / 1000
      )
    )
    : null;
  const interview_duration = durationMinutes

  return { token, sessionResumptionHandle, elapsedSeconds, segmentId: segment.id, interview_duration };
};

export const createOrgInterview = async (
  title: string,
  description: string,
  skills: string[],
  userId: number,
  email: string,
  orgId: string,
  slug: string,
  role: string,
  compName: string,
  durationMinutes: number,
  interviewType: interviewTypes,
  evalutionCriteria: EvalutionCriteria[],
  experienceLevel: experienceLevelTypes
) => {
  return db.transaction(async (tx: any) => {
    const interview = await tx.orm.public.Interview.create({
      title,
      description,
      skills,
      createdBy: userId,
      candidateEmail: email,
      tenantId: orgId,
      status: "PENDING",
      role,
      compName,
      slug,
      durationMinutes,
      interviewType,
      evalutionCriteria:
        evalutionCriteria as unknown as JsonValue,
      experienceLevel
    });

    await tx.orm.public.Notification.create({
      actorId: userId,
      tenantId: orgId,
      type: "INTERVIEW",
      message: `Interview created for ${email} by ${userId}`,
    });

    return interview;
  });
};

export const getOrgInterviews = async (tenantId: string) => {
  return await db.orm.public.Interview.where({
    tenantId: tenantId,
  })
    .select("title", "slug", "candidateEmail", "createdAt", "status")
    .all();
};


export const getOrgInterviewDetails = async (
  tenantId: string,
  slug: string,
) => {
  const interview = await db.orm.public.Interview.where({
    tenantId,
    slug,
  })
    .select(
      "id",
      "title",
      "description",
      "role",
      "compName",
      "score",
      "status",
      "skills",
      "createdAt",
      "tenantId",
      "endedAt",
      "startedAt",
      "expiresAt",
      "durationMinutes",
      "interviewType",
      "evalutionCriteria",
      "createdBy",
      "candidateEmail",
    )
    .include("InterviewSegment")
    .include("interviewcandidate", (candidate) =>
      candidate.include("resume")
    )
    .include("user", (user) => user.select("id", "name", "email"))
    .include("Message")
    .include("Report")
    .first();

  if (!interview) {
    throw new AppError("Interview not found", 404);
  }

  const videoUrls = await Promise.all(
    (interview.InterviewSegment ?? []).map(({ videoKey }) =>
      videoKey ? getSignedUrlFromS3(videoKey) : null
    )
  );

  const InterviewSegment = (interview.InterviewSegment ?? []).map(
    ({ videoKey, ...segment }) => segment
  );

  const resumeKey = interview.interviewcandidate?.resume?.fileKey;

  const fileUrl = resumeKey
    ? await getSignedUrlFromS3(resumeKey)
    : null;

  return {
    ...interview,
    InterviewSegment,
    interviewcandidate: interview.interviewcandidate
      ? {
        ...interview.interviewcandidate,
        resume: interview.interviewcandidate.resume
          ? {
            ...interview.interviewcandidate.resume,
            fileUrl,
            fileKey: null,
          }
          : null,
      }
      : null,
    videoUrls,
  };
};


export const createUserInterview = async (
  title: string,
  description: string,
  userId: number,
  email: string,
  tenantId: string,
  skills: string[],
  role: string,
  compName: string,
  durationMinutes: number,
  interviewType: interviewTypes,
  evalutionCriteria: EvalutionCriteria[],
  experienceLevel: experienceLevelTypes,
  resumeFocus?: types.createUserInterviewSchema["resumeFocus"],
  resumeMode?: string
) => {
  const slug = randomBytes(16).toString("hex");

  return await db.orm.public.Interview.create({
    title,
    description,
    createdBy: userId,
    candidateEmail: email,
    candidateId: userId,
    tenantId,
    status: "PENDING",
    skills,
    role,
    compName,
    slug,
    durationMinutes,
    interviewType,
    evalutionCriteria: evalutionCriteria as unknown as JsonValue,
    experienceLevel,
    ...(resumeFocus != null && typeof resumeFocus != undefined && { resumeFocus }),
    ...(resumeMode != null && { resumeMode })
  });
};

export const getUserInterviews = async (
  userId: number,
  userEmail: string,
) => {
  return await db.orm.public.Interview
    .where((i) =>
      and(
        i.createdBy.eq(userId),
        i.candidateEmail.eq(userEmail)
      )
    )
    .select("title", "slug", "candidateEmail", "createdAt", "status")
    .all();
};

export const getUserInterviewDetails = async (
  userId: number,
  userEmail: string,
  slug: string,
) => {
  const interview = await db.orm.public.Interview
    .where((i) =>
      and(
        i.slug.eq(slug),
        i.createdBy.eq(userId),
        i.candidateEmail.eq(userEmail),
      )
    )
    .include("InterviewSegment")
    .include("Message")
    .include("Report")
    .first();

  if (!interview) {
    throw new AppError("interview not found", 404);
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

export const createOrgCandidate = async (
  name: string,
  location: string | undefined,
  experience: string,
  phone: string | undefined,
  currRole: string,
  slug: string,
  tenantId: string,
  fileData?: any
) => {
  if (fileData) {
    const allowedTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    if (!allowedTypes.includes(fileData.mimetype)) {
      throw new AppError("Only PDF and DOCX files are allowed", 400);
    }
  }

  const interview = await db.orm.public.Interview.where({
    slug,
    tenantId,
  })
    .include("interviewcandidate")
    .first();

  if (!interview) {
    throw new AppError("interview not found", 404);
  }

  if (!interview.tenantId) {
    throw new AppError("interview doesn't belong to any organization", 403);
  }

  if (interview.interviewcandidate) {
    throw new AppError("candidate already exists", 403);
  }

  if (
    interview.startedAt ||
    interview.endedAt ||
    (interview.expiresAt &&
      Date.now() >= interview.expiresAt.epochMilliseconds)
  ) {
    throw new AppError("interview is not active", 403);
  }
  let key: string | undefined;
  if (fileData) {
    key = `user/documents/${crypto.randomUUID()}-${fileData.fileName}`;
    await uploadFileToS3(key, fileData.buffer, fileData.mimetype);
  }

  let result: { candidate: any; resume: any };
  try {
    result = await db.transaction(async (tx: any) => {
      const candidate = await tx.orm.public.Candidate.create({
        name, location, experience, phone, currRole,
        email: interview.candidateEmail,
        organizationId: interview.tenantId,
        interviewId: interview.id,
      });

      const resume = key
        ? await tx.orm.public.Resume.create({
          candidateId: candidate.id,
          fileUrl: `${process.env.R2_ENDPOINT}/${key}`,
          fileKey: key,
          status: "PENDING",
        })
        : null;

      return { candidate, resume };
    });
  } catch (err) {
    if (key) await deleteFileFromS3(key).catch(console.error);
    throw err;
  }

  const { candidate, resume } = result;
  if (resume) {
    try {
      await ResumeQueue.add(
        "process_Resume",
        {
          resumeId: resume.id,
          candidateId: candidate.id,
          fileKey: key,
          fileType: fileData.mimetype,
          fileName: fileData.fileName,
        },
        {
          jobId: `candidate_resume_${resume.id}`,
          attempts: 5,
          backoff: { type: "exponential", delay: 2000 },
        }
      );
    } catch (err) {
      console.error("Resume queue failed", resume.id, err);
    }
  }

  return candidate;
};



export const createInterviewUpload = async (interviewId: string, segmentId: string) => {
  const segment = await db.orm.public.InterviewSegment.where({
    id: segmentId,
    interviewId
  }).first();

  if (!segment) {
    throw new AppError("segment not found", 404)
  }

  if (segment.uploadId) {
    return segment.uploadId;
  }

  const interview = await db.orm.public.Interview.where({
    id: interviewId
  }).first();

  if (!interview?.startedAt || interview.endedAt || (interview.expiresAt &&
    Date.now() >= interview.expiresAt.epochMilliseconds)) {
    throw new AppError("Interview is not active", 409);
  }
  if (!segment.videoKey) {
    throw new AppError("Segment video key not found", 404);
  }

  const uploadId = await createMultipartUpload(segment?.videoKey);

  const updated = await db.orm.public.InterviewSegment.where({
    id: segmentId,
    interviewId,
    uploadId: null
  }).update({
    uploadId
  });

  if (updated) return updated.uploadId;

  const current = await db.orm.public.InterviewSegment.where({
    id: segmentId,
    interviewId
  }).first();

  if (!current?.uploadId) {
    throw new AppError("Could not create upload", 500);
  }

  return current.uploadId;
};

export const createUserInterviewMsg = async (
  senderId: number,
  interviewId: string,
  userMsg: string = "-",
  aiMsg: string = "-",
  askedAt: Date,
  segmentId: string,
  askedAtMs: number,
) => {
  const cacheKey = `interview-message:${interviewId}:${segmentId}`;

  let interview = await redis.get(cacheKey);

  if (!interview) {
    const interviewRecord = await db.orm.public.Interview
      .where({
        id: interviewId,
        createdBy: senderId,
      })
      .include("InterviewSegment", (intSeg) =>
        intSeg.where({
          id: segmentId,
        })
      )
      .first();

    if (!interviewRecord) {
      throw new AppError("interview not found", 404);
    }

    if (interviewRecord.InterviewSegment.length === 0) {
      throw new AppError("interview segment not found", 404);
    }

    interview = JSON.stringify({
      interviewId: interviewRecord.id,
      createdBy: interviewRecord.createdBy,
      startedAt: interviewRecord.startedAt?.epochMilliseconds ?? null,
      endedAt: interviewRecord.endedAt?.epochMilliseconds ?? null,
      expiresAt: interviewRecord.expiresAt?.epochMilliseconds ?? null,
      segmentId: interviewRecord.InterviewSegment[0].id
    });

    await redis.set(cacheKey, interview, "PX", 5 * 60 * 1000);
  }


  const cachedInterview = JSON.parse(interview);

  if (
    cachedInterview.interviewId !== interviewId ||
    cachedInterview.createdBy !== senderId ||
    segmentId !== cachedInterview.segmentId
  ) {
    throw new AppError("unauthorized interview access", 403);
  }

  const now = Date.now();

  if (
    cachedInterview.startedAt === null ||
    cachedInterview.endedAt !== null ||
    (cachedInterview.expiresAt !== null &&
      now >= cachedInterview.expiresAt)
  ) {
    throw new AppError("interview is not active", 409);
  }

  return db.orm.public.Message.create({
    senderId,
    interviewId,
    userMsg,
    aiMsg,
    askedAt: Temporal.Instant.fromEpochMilliseconds(askedAt.getTime()),
    askedAtMs,
    segmentId,
  });
};

export const createOrgInterviewMsg = async (
  interviewId: string,
  slug: string,
  userMsg: string = "-",
  aiMsg: string = "-",
  organizationId: string,
  askedAt: Date,
  segmentId: string,
  askedAtMs: number,
) => {
  const cacheKey = `interview-message:${organizationId}:${interviewId}:${segmentId}`;

  let cachedInterview = await redis.get(cacheKey);

  if (!cachedInterview) {
    const interview = await db.orm.public.Interview.where({
      id: interviewId,
      slug,
      tenantId: organizationId,
    }).include("InterviewSegment", (intSeg) =>
      intSeg.where({
        id: segmentId
      })
    ).first();

    if (!interview) {
      throw new AppError("interview not found", 404);
    }

    if (interview.InterviewSegment.length === 0) {
      throw new AppError("interview segment not found", 404);
    }

    cachedInterview = JSON.stringify({
      interviewId: interview.id,
      slug: interview.slug,
      organizationId: interview.tenantId,
      startedAt: interview.startedAt?.epochMilliseconds ?? null,
      endedAt: interview.endedAt?.epochMilliseconds ?? null,
      expiresAt: interview.expiresAt?.epochMilliseconds ?? null,
      segmentId: interview.InterviewSegment[0].id
    });

    await redis.set(cacheKey, cachedInterview, "PX", 5 * 60 * 1000);
  }

  const interview = JSON.parse(cachedInterview);

  if (
    interview.interviewId !== interviewId ||
    interview.slug !== slug ||
    interview.organizationId !== organizationId ||
    interview.segmentId !== segmentId
  ) {
    throw new AppError("unauthorized interview access", 403);
  }

  const now = Date.now();

  if (
    interview.startedAt === null ||
    interview.endedAt !== null ||
    (interview.expiresAt !== null &&
      now >= interview.expiresAt)
  ) {
    throw new AppError("interview is not active", 409);
  }

  return db.orm.public.Message.create({
    interviewId,
    userMsg,
    aiMsg,
    organizationId,
    askedAt: Temporal.Instant.fromEpochMilliseconds(askedAt.getTime()),
    askedAtMs,
    segmentId,
  });
};
