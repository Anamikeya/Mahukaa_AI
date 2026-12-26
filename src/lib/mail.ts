import "server-only";
import nodemailer from "nodemailer";

export async function sendMail(to: string, subject: string, text: string) {
  if (!process.env.SMTP_HOST) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP is not configured");
    console.log(`\n[mail not sent, SMTP is not set up]\nTo: ${to}\n${subject}\n${text}\n`);
    return;
  }
  const port = Number(process.env.SMTP_PORT ?? 465);
  await nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } })
    .sendMail({ from: process.env.MAIL_FROM, to, subject, text });
}
