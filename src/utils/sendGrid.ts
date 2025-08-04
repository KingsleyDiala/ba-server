import sgMail from "@sendgrid/mail";
import { MailDataRequired } from "@sendgrid/mail";
import { resetPasswordEmail } from "@/templates/email/resetPassword.js";
import { getUserService } from "@/services/db/auth/userService.js";
import { nanoid } from "nanoid";
import { createTokenRecord } from "@/services/db/auth/index.js";
import { env } from "@/config/env.js";

export const sendResetPasswordEmail = async (
  options: Partial<MailDataRequired>
) => {
  sgMail.setApiKey(env.SENDGRID_API_KEY);
  const token: string = nanoid(180);
  const url: string = `${env.CLIENT_URL}/auth/reset-password?token=${token}`;
  const recordId: string = nanoid(20);
  try {
    // Get user by email
    const user = await getUserService({ email: options.to as any });

    // Store token in db
    await createTokenRecord({ token, user_id: user.id, id: recordId });

    // Generate email html
    const emailHtml = resetPasswordEmail({
      userFirstName: user.first_name,
      resetPasswordLink: url,
    });

    const msg: any = { ...options, html: emailHtml };

    // Send email
    const response = await sgMail.send(msg);

    return response;
  } catch (error) {
    throw new Error(error);
  }
};
