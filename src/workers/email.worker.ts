import 'dotenv/config';
import redis from "../lib/redis.js";
import { Worker } from "bullmq";
import {
  invitationEmailTemplate,
  interviewEmailTemplate,
  sendEmail,
} from "../lib/email.js";




const worker = new Worker(
  "Email",
  async (job) => {

    if (job.name === "sendInvitationEmail") {
      const { email, tokenHash } = job.data;
      const link = `${process.env.FRONTEND_URL}/invitation/${tokenHash}`;


      const html = invitationEmailTemplate(link);

      await sendEmail(
        email,
        "You're invited to join our organization",
        html
      );

      return;
    }

    if (job.name === "sendInterviewEmail") {
      const { slug, companyName, role, email } = job.data;
        const link = `${process.env.FRONTEND_URL}/interview/${slug}`;
      const html = interviewEmailTemplate({
        interviewLink: link,
        companyName,
        jobRole: role,
      });


      await sendEmail(
        email,
        "Invitation for Interview",
        html
      );

      return;
    }

    throw new Error(`Unknown email job: ${job.name}`);
  },
  {
    connection: redis,
    concurrency: 3,
  }
);


worker.on("ready", () => {
  console.log("Email worker is ready and waiting for jobs");
});

worker.on("active", (job) => {
  console.log("Email job started:", job.id, job.name);
});

worker.on("completed", (job) => {
  console.log("Email job completed:", job.id);
});

worker.on("failed", (job, error) => {
  console.error("Email job failed:", job?.id, error);
});

worker.on("error", (error) => {
  console.error("Email worker error:", error);
});
