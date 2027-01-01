import { Worker, type Job } from "bullmq";
import { db } from "../prisma/db.js";
import redis from "../lib/redis.js";
import { AIAssessmentQueue } from "../lib/queue.js";
import { multiPartCompleted } from "../lib/s3.js";

const worker = new Worker(
  "Interview",
  async (job: Job<{ interviewId: string }>) => {
    if (job.name !== "expire_interview") {
      throw new Error(`Unknown job: ${job.name}`);
    }

    const { interviewId } = job.data;

    await db.orm.public.Interview
      .where({ id: interviewId, status: "IN_PROGRESS" })
      .update({ endedAt: Temporal.Now.instant(), status: "COMPELETED" });


    const interview = await db.orm.public.Interview
      .where({ id: interviewId })
      .include("InterviewSegment")
      .first();

    if (!interview) throw new Error(`Interview not found: ${interviewId}`);
    if (interview.status !== "COMPELETED") return;

    if (!interview.InterviewSegment.length) {
      throw new Error(`No segments for interview: ${interviewId}`);
    }

   for (const { uploadId, videoKey, id } of interview.InterviewSegment) {
  try {
    if (uploadId && videoKey) {
      await multiPartCompleted(videoKey, uploadId);
    }
  } finally {
    if (interview.tenantId) {
      await redis.del(
        `interview:${interview.tenantId}:${interview.id}:${id}`
      );
    } else {
      await redis.del(`interview:${interview.id}:${id}`);
    }
  }
}

   

    await AIAssessmentQueue.add(
      "skills_evaluation",
      { interviewId },
      {
        jobId: `assessment-${interviewId}`,
        attempts: 5,
        backoff: { type: "exponential", delay: 2000 },
      }
    );
  },
  { connection: redis, concurrency: 3 }
);

worker.on("ready", () => console.log("Interview worker is ready"));
worker.on("completed", (job) => console.log("Job completed:", job.id));
worker.on("failed", (job, error) => console.error("Job failed:", job?.id, error));
worker.on("stalled", (jobId) => console.warn("Job stalled:", jobId));
worker.on("error", (error) => console.error("Worker error:", error));

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, async () => {
    await worker.close();
    process.exit(0);
  });
}