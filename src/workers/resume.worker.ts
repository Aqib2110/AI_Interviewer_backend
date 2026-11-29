import "../lib/temporal.js";
import { db } from "../prisma/db.js";
import redis from "../lib/redis.js";
import { Worker } from "bullmq";
import { getFileFromS3 } from "../lib/s3.js";
import { parsePdfText, parseDocxText } from "../lib/parse.js";
import { gemini } from "../lib/gemini.js";
import { generateWithFallback } from "../lib/gemini.fallback.js";

export type ExperienceLevel =
  | "ENTRY_LEVEL"
  | "JUNIOR"
  | "MID_LEVEL"
  | "SENIOR";

export interface ParsedSkill {
  name: string;
  category: string;
  evidence: string;
}

export interface ParsedProject {
  name: string;
  summary: string;
  technologies: string[];
}

export interface ParsedResume {
  yearsOfExperience: number;
  estimatedLevel: ExperienceLevel;
  skills: ParsedSkill[];
  projects: ParsedProject[];
}

export interface StoredResumeData {
  file: {
    name: string;
    key: string;
    type: string;
    processedAt: string;
  };
  profile: ParsedResume;
}

const LEVELS: ExperienceLevel[] = [
  "ENTRY_LEVEL",
  "JUNIOR",
  "MID_LEVEL",
  "SENIOR",
];

function levelFromYears(years: number): ExperienceLevel {
  if (years < 1) return "ENTRY_LEVEL";
  if (years < 3) return "JUNIOR";
  if (years < 6) return "MID_LEVEL";
  return "SENIOR";
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item).trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function normalizeParsedResume(raw: any): ParsedResume {
  const years = Math.max(0, Number(raw?.yearsOfExperience) || 0);

  return {
    yearsOfExperience: years,
    estimatedLevel: LEVELS.includes(raw?.estimatedLevel)
      ? raw.estimatedLevel
      : levelFromYears(years),
    skills: uniqueBy<ParsedSkill>(
      Array.isArray(raw?.skills) ? raw.skills : [],
      (s) => String(s?.name ?? ""),
    ).slice(0, 30),
    projects: uniqueBy<ParsedProject>(
      Array.isArray(raw?.projects) ? raw.projects : [],
      (p) => String(p?.name ?? ""),
    ).slice(0, 8),
  };
}



const resumeProfileSchema = {
  type: "object",
  properties: {
    yearsOfExperience: {
      type: "number",
      description:
        "Total years of professional work experience shown in the resume, rounded to the nearest 0.5. Use 0 if there is none.",
    },
    estimatedLevel: {
      type: "string",
      enum: ["ENTRY_LEVEL", "JUNIOR", "MID_LEVEL", "SENIOR"],
      description:
        "ENTRY_LEVEL: fresher to 1 year. JUNIOR: 1 to 3 years. MID_LEVEL: 3 to 6 years. SENIOR: 6+ years. Base it on yearsOfExperience and the scope of the work described.",
    },
    skills: {
      type: "array",
      description:
        "Only skills that the resume shows evidence for. No duplicates.",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description:
              "Canonical skill name, for example Node.js, PostgreSQL, Docker.",
          },
          category: {
            type: "string",
            enum: [
              "Programming Language",
              "Framework",
              "Library",
              "Database",
              "Cloud",
              "DevOps",
              "Testing",
              "AI/ML",
              "Tool",
              "Other",
            ],
          },
          evidence: {
            type: "string",
            description:
              "One short sentence on where the resume shows this skill.",
          },
        },
        required: ["name", "category", "evidence"],
      },
    },
    projects: {
      type: "array",
      description:
        "Distinct projects from the resume, most relevant first. Names must be unique.",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Short project title as written in the resume.",
          },
          summary: {
            type: "string",
            description:
              "One or two sentences on what was built and the person's role.",
          },
          technologies: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["name", "summary", "technologies"],
      },
    },
  },
  required: ["yearsOfExperience", "estimatedLevel", "skills", "projects"],
};

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_EVALUATION_MODEL;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is missing");
}

if (!model) {
  throw new Error("GEMINI_EVALUATION_MODEL is missing");
}

const fallbackModels = (process.env.GEMINI_EVALUATION_FALLBACK_MODELS ?? "")
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);

const evaluationModels = [...new Set([model, ...fallbackModels])];

const worker = new Worker(
  "Resume",
  async (job) => {
    if (job.name !== "process_Resume") return;

    const { resumeId, userId, fileKey, fileType, candidateId, fileName } =
      job.data;

    try {
      console.log("Processing resume:", fileKey);

      if (userId == null && candidateId == null) {
        throw new Error("Resume owner is missing");
      }


      let parsedResumeText = "";

      const response = await getFileFromS3(fileKey);
      const buffer = await response?.Body?.transformToByteArray();

      if (!buffer) {
        throw new Error("File body is empty");
      }

      const fileBuffer = Buffer.from(buffer);

      if (fileType === "application/pdf") {
        parsedResumeText = await parsePdfText(fileBuffer);
      } else if (
        fileType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        parsedResumeText = await parseDocxText(fileBuffer);
      } else {
        throw new Error("Unsupported resume file type");
      }

      if (!parsedResumeText.trim()) {
        throw new Error("No readable text found in resume");
      }

      const modelResponse = await generateWithFallback(
        gemini,
        evaluationModels,
        {
          contents: parsedResumeText,
          config: {
            systemInstruction: `
You are an expert resume analyzer.

Extract a structured profile from the supplied resume.

Rules:
- Only include information that is explicitly stated or clearly demonstrated in the resume. Do not invent or infer anything.
- Skills: extract programming languages, frameworks, libraries, databases, cloud platforms, DevOps tools, testing tools, AI/ML technologies, and other technical skills. Include professional skills only when clearly supported.
- Normalize obvious variations of the same skill. Example: "React JS", "React.js" -> "React.js".
- Do not include duplicate skills.
- For every skill, give a concise evidence statement grounded in the resume and the most appropriate category.
- Projects: list distinct projects with a unique short name, a one or two sentence summary of what was built and the person's role, and the technologies used.
- yearsOfExperience: total professional work experience, rounded to the nearest 0.5. Use 0 if there is none.
- estimatedLevel: ENTRY_LEVEL (fresher to 1 year), JUNIOR (1 to 3 years), MID_LEVEL (3 to 6 years), SENIOR (6+ years).
- Ignore and never output names, emails, phone numbers, addresses, links, photos or other personal details.
- Return only the structured JSON response.
          `,
            responseMimeType: "application/json",
            responseJsonSchema: resumeProfileSchema,
          },
        },
        (text) => JSON.parse(text),
      );

      let parsedResume: ParsedResume;
      try {
        const raw =
          typeof modelResponse === "string"
            ? JSON.parse(
                modelResponse
                  .replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "")
                  .trim(),
              )
            : modelResponse;
        parsedResume = normalizeParsedResume(raw);
      } catch {
        throw new Error("Could not read the resume. Please try another file.");
      }

      if (
        parsedResume.skills.length === 0 &&
        parsedResume.projects.length === 0
      ) {
        throw new Error("No skills or projects found in the resume");
      }

      const storedResume: StoredResumeData = {
        file: {
          name: fileName || String(fileKey).split("/").pop() || "resume",
          key: fileKey,
          type: fileType,
          processedAt: new Date().toISOString(),
        },
        profile: parsedResume,
      };

      await db.transaction(async (tx) => {
        await tx.orm.public.Resume.where({
          id: resumeId,
           ...(userId != null && { userId: userId }),
    ...(candidateId != null && { candidateId: candidateId }),
        }).update({
          status: "PROCESSED",
          resume: JSON.stringify(storedResume),
        });

        if (userId) {
          await tx.orm.public.Notification.create({
            targetUserId: userId,
            actorId: userId,
            type: "RESUME",
            message: "Your resume is ready for the interview.",
          });
        }
      });

      console.log("Resume processed successfully:", resumeId);
    } catch (error) {
      console.error(
        "Error processing resume:",
        error instanceof Error ? error.message : error,
      );

      throw error;
    }
  },
  {
    connection: redis,
    concurrency: 3,
  },
);

worker.on("ready", () => {
  console.log("Resume worker is ready");
});

worker.on("active", (job) => {
  console.log("Resume job started:", job.id, job.name);
});

worker.on("completed", (job) => {
  console.log("Resume job completed:", job.id);
});

worker.on("error", (error) => {
  console.error("Resume worker error:", error);
});

worker.on("failed", async (job, error) => {
  if (!job) return;

  console.error(`Resume job failed: ${job.id}`, error.message);

  if (job.attemptsMade >= (job.opts.attempts ?? 1)) {
    try {
      const { userId, candidateId, resumeId } = job.data;

      if (userId == null && candidateId == null) return;

      await db.orm.public.Resume.where({
        id: resumeId,
         ...(userId != null && { userId: userId }),
    ...(candidateId != null && { candidateId: candidateId }),
      }).update({
        status: "FAILED",
      });
    } catch (updateError) {
      console.error("Failed to update resume status:", updateError);
    }
  }
});