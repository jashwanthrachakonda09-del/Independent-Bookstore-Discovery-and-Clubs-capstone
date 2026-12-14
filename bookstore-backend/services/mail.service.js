import { env } from "../config.js";
import { DevMailModel } from "../models/devmail.model.js";

// Development "inbox": the email is saved in MongoDB (see GET /api/dev/mails).
// In production this is where a real mail provider would be called.
export async function sendMail({ to, subject, text }) {
  if (env.isProduction) {
    // never print tokens / links in production logs
    console.log(`(mail provider not configured) mail to ${to}: ${subject}`);
    return;
  }
  await DevMailModel.create({ to, subject, text });
  console.log(`[dev mail] to=${to} subject="${subject}"`);
}
