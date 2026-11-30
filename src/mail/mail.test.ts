import { createServer } from "node:net";
import { expect, test } from "vitest";
import { smtpSender } from "./index.js";

const MAIL = { to: "a@example.com", subject: "Hello", text: "Text" };

test("without a server every send fails", async () => {
  await expect(smtpSender({ url: null, from: null })(MAIL)).rejects.toMatchObject({ code: "NO_SMTP" });
});

test("sends from the given address through the server", async () => {
  let got = "";
  const server = createServer((s) => {
    let data = false;
    s.write("220 test\r\n");
    s.on("data", (b) => {
      const text = b.toString();
      got += text;
      if (data) {
        if (!got.includes("\r\n.\r\n")) return;
        data = false;
        s.write("250 ok\r\n");
      } else if (/^DATA/i.test(text)) {
        data = true;
        s.write("354 go\r\n");
      } else s.write("250 ok\r\n");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  await smtpSender({ url: `smtp://127.0.0.1:${port}?ignoreTLS=true`, from: "app@example.com" })(MAIL);
  server.close();
  expect(got).toMatch(/MAIL FROM:<app@example\.com>/);
  expect(got).toMatch(/RCPT TO:<a@example\.com>/);
  expect(got).toContain("Subject: Hello");
});
