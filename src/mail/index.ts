// next-app-kit/mail: the app's own mail (the sign-in mail is Sesamcp's), through the same SMTP. A failed send throws; the caller logs it
// without the address.
export type Mail = { to: string; subject: string; text: string };
export type SendMail = (mail: Mail) => Promise<void>;

/** An SMTP server that never answers fails the send within these, instead of hanging the request. */
const TIMEOUTS = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };

/** Sends through `url`; without one every send fails with the code NO_SMTP. */
export function smtpSender(smtp: { url: string | null | undefined; from: string | null | undefined }): SendMail {
  return async (mail) => {
    if (!smtp.url) throw Object.assign(new Error("no SMTP server is set"), { code: "NO_SMTP" });
    const { createTransport } = await import("nodemailer");
    await createTransport({ url: smtp.url, ...TIMEOUTS }).sendMail({ from: smtp.from ?? undefined, ...mail });
  };
}
