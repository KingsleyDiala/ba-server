import sgMail from "@sendgrid/mail";
import { resetPasswordEmail } from "../email/resetPassword.js";
sgMail.setApiKey(process.env.SENDGRID_API_KEY);
export const sendResetPasswordEmail = async (options) => {
    try {
        const emailHtml = resetPasswordEmail({ userFirstname: 'Kingsley' });
        const msg = { ...options, html: emailHtml };
        const response = await sgMail.send(msg);
        console.log(response);
        return response;
    }
    catch (error) {
        console.log(error);
    }
};
//# sourceMappingURL=sendGrid.js.map