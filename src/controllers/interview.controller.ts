import { Request, Response, NextFunction } from "express";
import { AppError } from "../Errors/App.error.js";
import { emailQueue } from "../lib/queue.js";
import { randomBytes } from "crypto";
import * as interviewService from "../services/interview.service.js";
import type * as types from "../types/interview.types.js";


import {
  getNextRecordingPartUrls,
} from "../lib/s3.js";
import { db } from "../prisma/db.js";

export type interviewTypes = types.interviewTypeSchema;

export type experienceLevelTypes = types.experienceLevelSchema;

export type EvalutionCriteria = types.evaluationCriterionSchema;

export const createOrgInterviewSession = async (
  req: Request<{}, {}, types.createOrgInterviewSessionSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { slug, recordingMode, mimeType, deviceType } = req.body;

    const session = await interviewService.createOrgInterviewSession(slug, recordingMode, mimeType, deviceType);

    res.status(200).json({
      ...session,
    });
  } catch (error) {
    next(error);
  }
};

export const createSessionResumptionUpdate = async (
  req: Request<types.interviewParamsSchema, {}, types.createSessionResumptionUpdateSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { handle,slug } = req.body;
    const { interviewId } = req.params;
    await interviewService.createSessionResumptionUpdate(handle, interviewId, slug);
    return res.status(200).json({
      message: "sessionResumption updated successfully"
    })
  } catch (error) {
    next(error);
  }
}

export const createUserInterviewSession = async (
  req: Request<{}, {}, types.createUserInterviewSessionSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { slug, recordingMode, mimeType, deviceType } = req.body;

    const session = await interviewService.createUserInterviewSession(slug, req.user!.id, recordingMode, mimeType, deviceType);

    res.status(200).json({
      ...session
    });
  } catch (error) {
    next(error);
  }
};

export const createOrgInterview = async (
  req: Request<{}, {}, types.createOrgInterviewSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { title, email, description, skills, compName, role, durationMinutes, evalutionCriteria, interviewType, experienceLevel } = req.body;

  const slug = randomBytes(16).toString("hex");
  try {
    const interview = await interviewService.createOrgInterview(
      title,
      description,
      skills,
      req.user!.id,
      email,
      req.user!.tenantId!,
      slug,
      role,
      compName,
      durationMinutes,
      interviewType,
      evalutionCriteria,
      experienceLevel
    );

    await emailQueue.add("sendInterviewEmail", {
      email,
      slug,
      companyName: compName,
      role,
    }, {
      jobId: `email-${interview.id}`,
      attempts: 5,
      backoff: {
        type: "exponential",
        delay: 2000,
      }
    });

    return res.status(200).json({
      message: "Interview created successfully",
      interview
    });
  } catch (error) {
    next(error);
  }
};

export const getOrgInterviews = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const interviews = await interviewService.getOrgInterviews(
      req.user!.tenantId!,
    );

    return res.status(200).json({
      interviews,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrgInterviewDetails = async (
  req: Request<types.getOrgInterviewDetailsSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { slug } = req.params;

  try {
    const candidate = await interviewService.getOrgInterviewDetails(
      req.user!.tenantId!,
      slug,
    );

    return res.status(200).json({
      candidate,
    });
  } catch (error) {
    next(error);
  }
};

export const createUserInterview = async (
  req: Request<{}, {}, types.createUserInterviewSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { title, description, skills, compName, role, durationMinutes, evalutionCriteria, interviewType, experienceLevel, resumeMode, resumeFocus } = req.body;

  try {
    const interview = await interviewService.createUserInterview(
      title,
      description,
      req.user!.id,
      req.user!.email,
      req.user!.tenantId!,
      skills,
      role,
      compName,
      durationMinutes,
      interviewType,
      evalutionCriteria,
      experienceLevel,
      resumeFocus,
      resumeMode
    );

    return res.status(200).json({
      message: "Interview created successfully",
      interview
    });
  } catch (error) {
    next(error);
  }
};

export const getUserInterviews = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const interviews = await interviewService.getUserInterviews(req.user!.id, req.user!.email);

    return res.status(200).json({
      interviews,
    });
  } catch (error) {
    next(error);
  }
};

export const getUserInterviewDetails = async (
  req: Request<types.getUserInterviewDetailsSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { slug } = req.params;
    const candidate = await interviewService.getUserInterviewDetails(
      req.user!.id,
      req.user!.email,
      slug,
    );

    return res.status(200).json({
      candidate,
    });
  } catch (error) {
    next(error);
  }
};

export const createUserInterviewMsg = async (
  req: Request<{}, {}, types.createUserInterviewMsgSchema>,
  res: Response,
  next: NextFunction,
) => {
  const { interviewId, userMsg, aiMsg, askedAt, segmentId, askedAtMs } = req.body;

  try {
    await interviewService.createUserInterviewMsg(
      req.user!.id,
      interviewId,
      userMsg,
      aiMsg,
      askedAt,
      segmentId,
      askedAtMs
    );

    return res.status(200).json({
      message: "message created successfully",
    });
  } catch (error) {
    next(error);
  }
};

export const createOrgInterviewMsg = async (
  req: Request<{}, {}, types.createOrgInterviewMsgSchema>,
  res: Response,
  next: NextFunction
) => {
  const { organizationId, userMsg, aiMsg, interviewId, slug, askedAt, segmentId, askedAtMs } = req.body;

  try {
    await interviewService.createOrgInterviewMsg(
      interviewId,
      slug,
      userMsg,
      aiMsg,
      organizationId,
      askedAt,
      segmentId,
      askedAtMs
    );
    return res.status(200).json({
      message: "message created successfully",
    });
  } catch (error) {
    next(error);
  }
};

export const createInterviewUpload = async (
  req: Request<{}, {}, types.createInterviewUploadSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { interviewId, segmentId } = req.body;

    const uploadId = await interviewService.createInterviewUpload(interviewId, segmentId);

    return res.status(200).json({
      uploadId,
    });
  } catch (error) {
    next(error);
  }
};

export const interviewSegmentComplete = async (
  req: Request<types.interviewSegmentParamsSchema, {}, types.interviewSegmentCompleteSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { uploadId,interviewId,slug } = req.body;
    const { segmentId } = req.params;

    await interviewService.interviewSegmentComplete(uploadId, segmentId,interviewId,slug);

    res.status(200).json({
      message: "Upload completed successfully",
    });

  } catch (error) {
    next(error)
  }
}

export const getInterviewVideoSignedUrls = async (
  req: Request<{}, {}, types.getInterviewVideoSignedUrlsSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { interviewId, uploadId, segmentId } = req.body;

    const segment = await db.orm.public.InterviewSegment.where({
      interviewId,
      id: segmentId
    }).first();

    if (!segment) {
      throw new AppError("segment not found", 400)
    }

    const interview = await db.orm.public.Interview.where({
      id: interviewId
    }).first();

    if (!interview) {
      throw new AppError("interview not found", 400)
    }

    if (
      !interview.startedAt || interview.endedAt || (interview.expiresAt &&
        Date.now() >= interview.expiresAt.epochMilliseconds)
    ) {
      throw new AppError("interview is not active", 400);
    }

    const {
      startPart,
      count,
      urls,
    } = await getNextRecordingPartUrls(segment?.videoKey, uploadId);

    return res.status(200).json({
      startPart,
      count,
      urls,
    });
  } catch (error) {
    next(error);
  }
};

export const createOrgCandidate = async (
  req: Request<{}, {}, types.createOrgCandidateSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const {
      name,
      location,
      experience,
      phone,
      currRole,
      slug,
      tenantId,
    } = req.body;

    const fileData = req.file
      ? {
        mimetype: req.file.mimetype,
        fileName: req.file.originalname,
        buffer: req.file.buffer,
      }
      : undefined;

    await interviewService.createOrgCandidate(
      name,
      location,
      experience,
      phone,
      currRole,
      slug,
      tenantId,
      fileData,
    );

    return res.status(201).json({
      message: "Candidate created successfully",
    });
  } catch (error) {
    next(error);
  }
};