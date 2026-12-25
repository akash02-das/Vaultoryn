import { SMTPServer } from "smtp-server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const port = vi.hoisted(() => {
  const port = 42_525;
  process.env.SMTP_URL = `smtp://127.0.0.1:${port}`;
  process.env.MAIL_FROM = "Vaultoryn <hello@example.test>";
  return port;
});

import { sendMail } from "@/lib/mail";

const received: string[] = [];
const server = new SMTPServer({
  authOptional: true,
  disabledCommands: ["STARTTLS"],
  onData(stream, _session, done) {
    let data = "";
    stream.on("data", (chunk) => (data += chunk));
    stream.on("end", () => {
      received.push(data);
      done();
    });
  },
});

beforeAll(() => new Promise<void>((resolve) => void server.listen(port, "127.0.0.1", resolve)));
afterAll(() => new Promise<void>((resolve) => server.close(resolve)));

describe("email over SMTP", () => {
  it("delivers the message with sender, recipient and subject", async () => {
    await sendMail({ to: "someone@example.test", subject: "Hello", text: "Body text" });
    expect(received[0]).toContain("To: someone@example.test");
    expect(received[0]).toContain("From: Vaultoryn <hello@example.test>");
    expect(received[0]).toContain("Subject: Hello");
    expect(received[0]).toContain("Body text");
  });
});
