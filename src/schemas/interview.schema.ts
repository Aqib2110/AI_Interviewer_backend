import { z } from "zod";

const requiredString = z.string().trim().min(1);

export const interviewTypeSchema = z.enum([
  "TECHNICAL",
  "BEHAVIORAL",
  "PROJECT_BASED",
  "MIXED",
  "HR",
]);

export const experienceLevelSchema = z.enum([
  "ENTRY_LEVEL",
  "JUNIOR",
  "MID_LEVEL",
  "SENIOR",
]);

export const evaluationCriterionSchema = z.object({
  name: requiredString,
  weight: z.number().min(0).max(100),
  description: requiredString,
});

export const evaluationCriteriaSchema = z
  .array(evaluationCriterionSchema)
  .min(1)
  .refine(
    (criteria) => criteria.reduce((total, item) => total + item.weight, 0) <= 100,
    { message: "Total weight of evaluation criteria must not exceed 100" }
  );

const interviewSessionSchema = z.object({
  slug: requiredString,
  recordingMode: requiredString,
  mimeType: requiredString,
  deviceType: requiredString,
});

export const createOrgInterviewSessionSchema = interviewSessionSchema;

export const createUserInterviewSessionSchema = interviewSessionSchema;

export const createSessionResumptionUpdateSchema = z.object({
  handle: requiredString
});

export const interviewParamsSchema = z.object({
  interviewId: requiredString,
});

const baseInterviewSchema = z.object({
  title: requiredString,
  description: requiredString,
  skills: z.array(requiredString).min(1),
  compName: requiredString,
  role: requiredString,
  durationMinutes: z.number().int().positive().max(15),
  evalutionCriteria: evaluationCriteriaSchema,
  interviewType: interviewTypeSchema,
  experienceLevel: experienceLevelSchema,
});

export const createOrgInterviewSchema = baseInterviewSchema.extend({
  email: z.string().trim().email(),
});

export const createUserInterviewSchema = baseInterviewSchema.extend({
  resumeMode: requiredString.optional(),
  resumeFocus: z.array(requiredString).optional(),
});

const messageTimingSchema = z.object({
  interviewId: requiredString,
 askedAt: z.string().datetime().transform((value) => new Date(value)),
  segmentId: requiredString,
  askedAtMs: z.number().int().nonnegative(),
});

export const createUserInterviewMsgSchema = messageTimingSchema.extend({
  userMsg: requiredString,
  aiMsg: requiredString,
});

export const createOrgInterviewMsgSchema = messageTimingSchema.extend({
  organizationId: requiredString,
  slug: requiredString,
  interviewId: requiredString,
  segmentId: requiredString,
  userMsg: z.string().optional(),
  aiMsg: z.string().optional(),
  askedAt: z.coerce.date(),
  askedAtMs: z.number(),
});

export const createInterviewUploadSchema = z.object({
  interviewId: requiredString,
  segmentId: requiredString,
});

export const interviewSegmentCompleteSchema = z.object({
  uploadId: requiredString,
});

export const interviewSegmentParamsSchema = z.object({
  segmentId: requiredString,
});

export const getInterviewVideoSignedUrlsSchema = z.object({
  interviewId: requiredString,
  uploadId: requiredString,
  segmentId: requiredString,
});

export const createOrgCandidateSchema = z.object({
  name: requiredString,
  location: z.string().trim().optional(),
  experience: requiredString,
  phone: z.string().trim().optional(),
  currRole: requiredString,
  slug: requiredString,
  tenantId: requiredString,
});


export const uploadedFileSchema = z
  .object({
    mimetype: requiredString,
    originalname: requiredString,
    buffer: z.instanceof(Buffer),
  })
  .optional();

export const interviewSlugParamsSchema = z.object({
  slug: requiredString,
});


export const getOrgInterviewDetailsSchema = z.object({
  slug: requiredString,
});



export const getUserInterviewDetailsSchema = z.object({
  slug: requiredString,
});