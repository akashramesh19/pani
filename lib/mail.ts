import fs from "node:fs";
import nodemailer from "nodemailer";

export function gmailConfigured() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export async function sendBriefing(input: {
  to: string;
  subject: string;
  text: string;
  attachments: { filename: string; path: string }[];
}) {
  if (!gmailConfigured()) {
    return { accepted: false, reason: "Gmail is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD." };
  }
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  const attachments = input.attachments.filter((file) => fs.existsSync(file.path));
  const info = await transport.sendMail({
    from: process.env.GMAIL_USER,
    to: input.to || process.env.GMAIL_USER,
    subject: input.subject,
    text: input.text,
    attachments,
  });
  return { accepted: true, reason: info.response || "accepted" };
}
