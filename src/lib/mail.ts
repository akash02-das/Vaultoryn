import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { env } from "./env";

export type Mail = { to: string; subject: string; text: string };

export async function sendMail(mail: Mail) {
  if (env.SMTP_URL) {
    await nodemailer.createTransport(env.SMTP_URL).sendMail({ from: env.MAIL_FROM, ...mail });
    return;
  }
  // Without SMTP, messages go to a local folder. Production must opt in explicitly.
  if (env.NODE_ENV === "production" && !env.MAIL_OUTBOX) {
    throw new Error("SMTP_URL is required in production");
  }
  const directory = path.resolve(/* turbopackIgnore: true */ env.MAIL_OUTBOX ?? ".mail");
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, `${Date.now()}-${crypto.randomUUID()}.json`),
    JSON.stringify(mail),
  );
  if (env.NODE_ENV === "development") console.log(`[mail] ${mail.subject}\n${mail.text}`);
}
