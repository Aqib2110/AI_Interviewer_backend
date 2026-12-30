import "dotenv/config";
import redis from "../lib/redis.js";
import { Worker, UnrecoverableError } from "bullmq";
import {
  invitationEmailTemplate,
  interviewEmailTemplate,
  sendEmail,
} from "../lib/email.js";

const frontendUrl = process.env.FRONTEND_URL?.replace(/\/+$/, "");

if (!frontendUrl) {
  throw new Error("FRONTEND_URL is missing");
}

const worker = new Worker(
  "Email",
  async (job) => {
    if (job.name === "sendInvitationEmail") {
      const { email, tokenHash } = job.data;

      await sendEmail(
        email,
        "You're invited to join our organization",
        invitationEmailTemplate(`${frontendUrl}/invitation/${tokenHash}`),
      );

      return;
    }

    if (job.name === "sendInterviewEmail") {
      const { slug, companyName, role, email } = job.data;

      await sendEmail(
        email,
        "Invitation for Interview",
        interviewEmailTemplate({
          interviewLink: `${frontendUrl}/interview/${slug}`,
          companyName,
          jobRole: role,
        }),
      );

      return;
    }

    throw new UnrecoverableError(`Unknown email job: ${job.name}`);
  },
  { connection: redis, concurrency: 3 },
);

worker.on("ready", () => console.log("Email worker is ready"));
worker.on("completed", (job) => console.log("Email job completed:", job.id));
worker.on("failed", (job, error) => console.error("Email job failed:", job?.id, error));
worker.on("stalled", (jobId) => console.warn("Email job stalled:", jobId));
worker.on("error", (error) => console.error("Email worker error:", error));
worker.on("active", (job) =>
  console.log("Email job started:", job.id, job.name),
);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, async () => {
    await worker.close();
    process.exit(0);
  });
}