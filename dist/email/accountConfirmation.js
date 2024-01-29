import { Body, Button, Container, Head, Html, Img, Link, Preview, Section, Text, } from "@react-email/components";
export const DropboxResetPasswordEmail = ({ userFirstname = "Kingsley", resetPasswordLink = "#", }) => {
    return (React.createElement(Html, null,
        React.createElement(Head, null),
        React.createElement(Preview, null, "BA Business Manager reset your password"),
        React.createElement(Body, { style: main },
            React.createElement(Container, { style: container },
                React.createElement(Img, { src: `https://ba-bildungsakademie.vercel.app/_next/image?url=https%3A%2F%2Fmedia.graphassets.com%2FglNAkem7SIWgSFiEJ5ie%3F_gl%3D1*ljn4ch*_ga*NjMwNTM3MTYuMTY1Nzc4NjAzMA..*_ga_G6FYGSYGZ4*MTY2MzYxNTg4Ny4zOC4xLjE2NjM2MTYwMDUuMjEuMC4w&w=256&q=75`, width: "auto", height: "70", alt: "Dropbox" }),
                React.createElement(Section, null,
                    React.createElement(Text, { style: text },
                        "Hi ",
                        userFirstname,
                        ","),
                    React.createElement(Text, { style: text }, "Someone recently requested a password change for your Business Manager account account. If this was you, you can set a new password here:"),
                    React.createElement(Button, { style: button, href: resetPasswordLink }, "Reset password"),
                    React.createElement(Text, { style: text }, "If you don't want to change your password or didn't request this, just ignore and delete this message."),
                    React.createElement(Text, { style: text },
                        "To keep your account secure, please don't forward this email to anyone. Contact our Help Center for",
                        " ",
                        React.createElement(Link, { style: anchor, href: "https://ba-bildungsakademie.vercel.app" }, "more security help.")),
                    React.createElement(Text, { style: text }, "Happy Working!"))))));
};
export default DropboxResetPasswordEmail;
const main = {
    backgroundColor: "#f6f9fc",
    padding: "10px 0",
};
const container = {
    backgroundColor: "#ffffff",
    border: "1px solid #f0f0f0",
    padding: "45px",
};
const text = {
    fontSize: "16px",
    fontFamily: "'Poppins', sans-serif",
    fontWeight: "400",
    color: "#404040",
    lineHeight: "26px",
    opacity: "0.8",
};
const button = {
    backgroundColor: "#007ee6",
    borderRadius: "4px",
    color: "#fff",
    fontFamily: "'Open Sans', 'Helvetica Neue', Arial",
    fontSize: "15px",
    textDecoration: "none",
    textAlign: "center",
    display: "block",
    width: "210px",
    padding: "14px 7px",
};
const anchor = {
    textDecoration: "underline",
};
//# sourceMappingURL=accountConfirmation.js.map