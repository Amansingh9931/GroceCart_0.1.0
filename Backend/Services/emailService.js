import nodemailer from "nodemailer";

let transporter;

const getTransporter = () => {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD,
          }
        : undefined,
    });
  }
  return transporter;
};

export const sendPasswordResetEmail = async ({ to, resetUrl }) => {
  const mailTransporter = getTransporter();
  if (!mailTransporter) {
    console.error("Password reset email skipped: SMTP_HOST is not configured");
    throw new Error("Password reset email is unavailable");
  }

  await mailTransporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: "Reset your GroceCart password",
    text: `Reset your password using this link. It expires in 15 minutes:\n\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
  });
};

export const sendDeliveryOtpEmail = async ({ to, otp }) => {
  const mailTransporter = getTransporter();
  if (!mailTransporter) return;
  await mailTransporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: "Your GroceCart delivery OTP",
    text: `Your delivery OTP is ${otp}. It expires in 24 hours.`,
  });
};
