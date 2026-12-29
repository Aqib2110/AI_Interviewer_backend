import type { z } from "zod";
import type * as schemas from "../schemas/interview.schema.js";

export type interviewTypeSchema = z.infer<typeof schemas.interviewTypeSchema>;

export type experienceLevelSchema = z.infer<typeof schemas.experienceLevelSchema>;

export type evaluationCriterionSchema = z.infer<typeof schemas.evaluationCriterionSchema>;

export type evaluationCriteriaSchema = z.infer<typeof schemas.evaluationCriteriaSchema>;

export type createOrgInterviewSessionSchema = z.infer<typeof schemas.createOrgInterviewSessionSchema>;

export type createUserInterviewSessionSchema = z.infer<typeof schemas.createUserInterviewSessionSchema>;

export type createSessionResumptionUpdateSchema = z.infer<typeof schemas.createSessionResumptionUpdateSchema>;

export type interviewParamsSchema = z.infer<typeof schemas.interviewParamsSchema>;

export type createOrgInterviewSchema = z.infer<typeof schemas.createOrgInterviewSchema>;

export type createUserInterviewSchema = z.infer<typeof schemas.createUserInterviewSchema>;

export type createUserInterviewMsgSchema = z.infer<typeof schemas.createUserInterviewMsgSchema>;

export type createOrgInterviewMsgSchema = z.infer<typeof schemas.createOrgInterviewMsgSchema>;

export type createInterviewUploadSchema = z.infer<typeof schemas.createInterviewUploadSchema>;

export type interviewSegmentCompleteSchema = z.infer<typeof schemas.interviewSegmentCompleteSchema>;

export type interviewSegmentParamsSchema = z.infer<typeof schemas.interviewSegmentParamsSchema>;

export type getInterviewVideoSignedUrlsSchema = z.infer<typeof schemas.getInterviewVideoSignedUrlsSchema>;

export type createOrgCandidateSchema = z.infer<typeof schemas.createOrgCandidateSchema>;

export type uploadedFileSchema = z.infer<typeof schemas.uploadedFileSchema>;

export type interviewSlugParamsSchema = z.infer<typeof schemas.interviewSlugParamsSchema>;


export type getOrgInterviewDetailsSchema = z.infer<typeof schemas.getOrgInterviewDetailsSchema>;


export type getUserInterviewDetailsSchema = z.infer<typeof schemas.getUserInterviewDetailsSchema>;