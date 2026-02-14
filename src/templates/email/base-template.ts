/**
 * Base Email Template Builder
 * Provides the common HTML structure, styles, and footer for all email templates.
 * Uses company settings for branding consistency.
 */

import type { EmailCompanyData, BaseEmailOptions } from "./types.js";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load SVG badges as base64 data URIs
const loadSvgAsBase64 = (filename: string): string => {
  try {
    const svgPath = path.join(__dirname, "..", "..", "assets", "email", filename);
    const svgContent = fs.readFileSync(svgPath, "utf-8");
    const base64 = Buffer.from(svgContent).toString("base64");
    return `data:image/svg+xml;base64,${base64}`;
  } catch (error) {
    console.error(`Failed to load SVG badge: ${filename}`, error);
    return "";
  }
};

// Pre-load the badge images
const APP_STORE_BADGE = loadSvgAsBase64("app-store-badge.svg");
const GOOGLE_PLAY_BADGE = loadSvgAsBase64("google-play-badge.svg");

/**
 * CSS styles shared across all email templates
 */
const getEmailStyles = (): string => `
  body {
    padding: 0 !important;
    margin: 0 auto !important;
    display: block !important;
    min-width: 100% !important;
    width: 100% !important;
    background: #f4ecfa;
    -webkit-text-size-adjust: none;
  }
  a {
    color: #0a3172;
    text-decoration: none;
  }
  p {
    padding: 0 !important;
    margin: 0 !important;
  }
  img {
    margin: 0 !important;
    -ms-interpolation-mode: bicubic;
  }
  a[x-apple-data-detectors] {
    color: inherit !important;
    text-decoration: inherit !important;
    font-size: inherit !important;
    font-family: inherit !important;
    font-weight: inherit !important;
    line-height: inherit !important;
  }
  .btn-16 a {
    display: block;
    padding: 15px 35px;
    text-decoration: none;
  }
  .l-white a { color: #ffffff; }
  .l-black a { color: #282828; }
  .l-grey a { color: #6e6e6e; }
  .l-purple a { color: #0a3172; }
  .gradient {
    background: linear-gradient(to right, #25a0d5 0%, #0a3172 100%);
  }
  .btn-secondary {
    border-radius: 10px;
    background: linear-gradient(to right, #25a0d5 0%, #0a3172 100%);
  }
  /* Mobile styles */
  @media only screen and (max-device-width: 480px), only screen and (max-width: 480px) {
    .mpx-10 { padding-left: 10px !important; padding-right: 10px !important; }
    .mpx-15 { padding-left: 15px !important; padding-right: 15px !important; }
    u + .body .gwfw { width: 100% !important; width: 100vw !important; }
    .td, .m-shell { width: 100% !important; min-width: 100% !important; }
    .mt-center { text-align: center !important; }
    .fluid-img img { width: 100% !important; max-width: 100% !important; height: auto !important; }
    .column, .column-top { float: left !important; width: 100% !important; display: block !important; }
    .m-hide { display: none !important; width: 0 !important; height: 0 !important; }
    .mw-100p { width: 100% !important; }
    /* 15% icon reduction on mobile (100px -> 85px) with proper aspect ratio */
    .m-icon-reduce img {
      height: 85px !important;
      max-width: 85px !important;
      width: auto !important;
    }
    /* Social media icons - reduce slightly to 30px on mobile */
    .m-social-icon img {
      width: 30px !important;
      height: 30px !important;
    }
    /* App store badges - reduce to 140px width on mobile */
    .m-app-badge img {
      width: 140px !important;
      height: auto !important;
    }
    /* Remove negative margin on app badges for mobile to prevent overlap */
    .m-app-badge {
      margin-left: 0 !important;
    }
    .m-app-badge a {
      margin-left: 0 !important;
    }
    /* Reduce vertical spacing around app badges and footer on mobile */
    .pb-10 {
      padding-bottom: 2px !important;
    }
    .pb-20 {
      padding-bottom: 10px !important;
    }
  }
`;

/**
 * Render the logo section
 */
const renderLogo = (company: EmailCompanyData): string => {
  if (!company.companyLogo) {
    return "";
  }

  const logoImg = `<img src="${company.companyLogo}" width="212" height="auto" border="0" alt="${company.companyName || "Logo"}" />`;

  if (company.companyWebsite) {
    const websiteUrl = company.companyWebsite.startsWith("http")
      ? company.companyWebsite
      : `https://${company.companyWebsite}`;
    return `<a href="${websiteUrl}" target="_blank">${logoImg}</a>`;
  }

  return logoImg;
};

/**
 * Render social media icons
 */
const renderSocialIcons = (company: EmailCompanyData): string => {
  const socials = [
    {
      url: company.facebookUrl,
      icon: "https://cdn-icons-png.flaticon.com/512/13266/13266170.png",
      alt: "Facebook",
    },
    {
      url: company.instagramUrl,
      icon: "https://cdn-icons-png.flaticon.com/512/1077/1077042.png",
      alt: "Instagram",
    },
    {
      url: company.twitterUrl,
      icon: "https://cdn-icons-png.flaticon.com/512/5968/5968958.png",
      alt: "Twitter",
    },
    {
      url: company.linkedinUrl,
      icon: "https://cdn-icons-png.flaticon.com/512/13266/13266142.png",
      alt: "LinkedIn",
    },
  ];

  return socials
    .filter(s => s.url)
    .map(
      s => `
      <td class="img m-social-icon" width="34" style="font-size: 0pt; line-height: 0pt; text-align: left;">
        <a href="${s.url}" target="_blank">
          <img src="${s.icon}" width="34" height="34" border="0" alt="${s.alt}" style="filter: brightness(0) invert(1);" />
        </a>
      </td>
      <td class="img" width="15" style="font-size: 0pt; line-height: 0pt; text-align: left;"></td>
    `
    )
    .join("");
};

/**
 * Render app download buttons (App Store + Google Play)
 * Badges are positioned side by side with proper sizing
 */
const renderAppDownloadButtons = (company: EmailCompanyData): string => {
  const appStoreUrl = company.appStoreUrl || "#";
  const googlePlayUrl = company.googlePlayUrl || "#";

  // Use the pre-loaded SVG badges as base64 data URIs
  const appStoreBadge = APP_STORE_BADGE;
  const googlePlayBadge = GOOGLE_PLAY_BADGE;

  // If badges couldn't be loaded, don't render anything
  if (!appStoreBadge && !googlePlayBadge) {
    return "";
  }

  return `
    <tr>
      <td align="center" class="pb-10" style="padding-bottom: 8px;">
        <table border="0" cellspacing="0" cellpadding="0" role="presentation">
          <tr>
            ${
              appStoreBadge
                ? `<td class="m-app-badge">
                <a href="${appStoreUrl}" target="_blank" style="display: inline-block;">
                  <img src="${appStoreBadge}" width="160" height="48" border="0" alt="Download on the App Store" style="display: block;" />
                </a>
              </td>`
                : ""
            }
            ${
              googlePlayBadge
                ? `<td class="m-app-badge" style="margin-left: -40px;">
                <a href="${googlePlayUrl}" target="_blank" style="display: inline-block; margin-left: -40px;">
                  <img src="${googlePlayBadge}" width="160" height="48" border="0" alt="Get it on Google Play" style="display: block;" />
                </a>
              </td>`
                : ""
            }
          </tr>
        </table>
      </td>
    </tr>
  `;
};

/**
 * Render the footer contact information
 */
const renderFooterContact = (company: EmailCompanyData): string => {
  const parts: string[] = [];

  if (company.companyAddress) {
    parts.push(`${company.companyAddress}<br />`);
  }

  const phones: string[] = [];
  if (company.companyPhoneOne) {
    phones.push(
      `<a href="tel:${company.companyPhoneOne}" target="_blank" class="link c-white" style="text-decoration: none; color: #ffffff;"><span class="link c-white" style="text-decoration: none; color: #ffffff;">${company.companyPhoneOne}</span></a>`
    );
  }
  if (company.companyPhoneTwo) {
    phones.push(
      `<a href="tel:${company.companyPhoneTwo}" target="_blank" class="link c-white" style="text-decoration: none; color: #ffffff;"><span class="link c-white" style="text-decoration: none; color: #ffffff;">${company.companyPhoneTwo}</span></a>`
    );
  }
  if (phones.length > 0) {
    parts.push(phones.join(" - "));
  }

  const contacts: string[] = [];
  if (company.companyEmail) {
    contacts.push(
      `<a href="mailto:${company.companyEmail}" target="_blank" class="link c-white" style="text-decoration: none; color: #ffffff;"><span class="link c-white" style="text-decoration: none; color: #ffffff;">${company.companyEmail}</span></a>`
    );
  }
  if (company.companyWebsite) {
    const websiteUrl = company.companyWebsite.startsWith("http")
      ? company.companyWebsite
      : `https://${company.companyWebsite}`;
    contacts.push(
      `<a href="${websiteUrl}" target="_blank" class="link c-white" style="text-decoration: none; color: #ffffff;"><span class="link c-white" style="text-decoration: none; color: #ffffff;">${company.companyWebsite}</span></a>`
    );
  }
  if (contacts.length > 0) {
    parts.push("<br />" + contacts.join(" - "));
  }

  return parts.join("");
};

/**
 * Build the complete email HTML using the base template
 */
export function buildEmailTemplate(options: BaseEmailOptions, company: EmailCompanyData): string {
  const {
    title,
    heading,
    headerImage,
    headerImageAlt,
    headerImageHeight = 100,
    skipMobileIconReduction = false,
    content,
    footerNote,
  } = options;

  // Default header image - 2FA/security themed
  const defaultHeaderImage = "https://cdn-icons-png.flaticon.com/512/17361/17361298.png";
  const imageUrl = headerImage || defaultHeaderImage;
  const imageAlt = headerImageAlt || heading;

  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <!--[if gte mso 9]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:AllowPNG />
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <meta http-equiv="Content-type" content="text/html; charset=utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="format-detection" content="date=no" />
  <meta name="format-detection" content="address=no" />
  <meta name="format-detection" content="telephone=no" />
  <meta name="x-apple-disable-message-reformatting" />
  <!--[if !mso]><!-->
  <link href="https://fonts.googleapis.com/css?family=PT+Sans:400,400i,700,700i&display=swap" rel="stylesheet" />
  <!--<![endif]-->
  <title>${title}</title>
  <!--[if gte mso 9]>
  <style type="text/css" media="all">
    sup { font-size: 100% !important; }
  </style>
  <![endif]-->
  <style type="text/css" media="screen">${getEmailStyles()}</style>
</head>
<body class="body" style="padding: 0 !important; margin: 0 auto !important; display: block !important; min-width: 100% !important; width: 100% !important; background: #f4ecfa; -webkit-text-size-adjust: none;">
  <div>
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 0; padding: 0; width: 100%; height: 100%" bgcolor="#f4ecfa" class="gwfw">
      <tr>
        <td style="margin: 0; padding: 0; width: 100%; height: 100%" align="center" valign="top">
          <table width="600" border="0" cellspacing="0" cellpadding="0" class="m-shell">
            <tr>
              <td class="td" style="width: 600px; min-width: 600px; font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal;">
                <table width="100%" border="0" cellspacing="0" cellpadding="0">
                  <tr>
                    <td class="mpx-10">
                      <!-- Top -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0">
                        <tr>
                          <td class="text-12 c-grey l-grey a-right py-20" style="font-size: 12px; line-height: 16px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; color: #6e6e6e; text-align: right; padding-top: 20px; padding-bottom: 20px;">
                            <span style="text-decoration: none; color: #6e6e6e;">${company.companyName}</span>
                          </td>
                        </tr>
                      </table>
                      <!-- END Top -->

                      <!-- Container -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0">
                        <tr>
                          <td class="gradient pt-10" style="border-radius: 10px 10px 0 0; padding-top: 10px;" bgcolor="#25a0d5">
                            <table width="100%" border="0" cellspacing="0" cellpadding="0">
                              <tr>
                                <td style="border-radius: 10px 10px 0 0" bgcolor="#ffffff">
                                  <!-- Logo -->
                                  <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                    <tr>
                                      <td class="img-center p-30 px-15" style="font-size: 0pt; line-height: 0pt; text-align: center; padding: 30px; padding-left: 15px; padding-right: 15px;">
                                        ${renderLogo(company)}
                                      </td>
                                    </tr>
                                  </table>
                                  <!-- END Logo -->

                                  <!-- Main Content -->
                                  <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                    <tr>
                                      <td class="px-50 mpx-15" style="padding-left: 50px; padding-right: 50px;">
                                        <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                          <tr>
                                            <td class="pb-50" style="padding-bottom: 50px;">
                                              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                <!-- Header Image -->
                                                <tr>
                                                  <td class="fluid-img img-center pb-50${skipMobileIconReduction ? "" : " m-icon-reduce"}" style="font-size: 0pt; line-height: 0pt; text-align: center; padding-bottom: 50px;">
                                                    <img src="${imageUrl}" width="auto" height="${headerImageHeight}" border="0" alt="${imageAlt}" />
                                                  </td>
                                                </tr>
                                                <!-- Heading -->
                                                <tr>
                                                  <td class="title-36 a-center pb-15" style="font-size: 36px; line-height: 40px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-bottom: 15px;">
                                                    <strong>${heading}</strong>
                                                  </td>
                                                </tr>
                                                <!-- Content -->
                                                ${content}
                                              </table>
                                            </td>
                                          </tr>
                                        </table>
                                      </td>
                                    </tr>
                                  </table>
                                  <!-- END Main Content -->
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>
                      <!-- END Container -->

                      <!-- Footer -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0">
                        <tr>
                          <td class="p-50 mpx-15 gradient" style="border-radius: 0 0 10px 10px; padding: 50px;">
                            <table width="100%" border="0" cellspacing="0" cellpadding="0">
                              <!-- Social Icons -->
                              <tr>
                                <td align="center" class="pb-20" style="padding-bottom: 20px;">
                                  <table border="0" cellspacing="0" cellpadding="0">
                                    <tr>
                                      ${renderSocialIcons(company)}
                                    </tr>
                                  </table>
                                </td>
                              </tr>
                              <!-- App Download Buttons -->
                              ${renderAppDownloadButtons(company)}
                              <!-- Contact Info -->
                              <tr>
                                <td class="text-14 lh-24 a-center c-white l-white pb-20" style="font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 24px; text-align: center; color: #ffffff; padding-bottom: 20px;">
                                  ${renderFooterContact(company)}
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>
                      <!-- END Footer -->

                      <!-- Bottom Note -->
                      ${
                        footerNote
                          ? `
                      <table width="100%" border="0" cellspacing="0" cellpadding="0">
                        <tr>
                          <td class="text-12 lh-22 a-center c-grey l-grey py-20" style="font-size: 12px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-top: 20px; padding-bottom: 20px;">
                            ${footerNote}
                          </td>
                        </tr>
                      </table>
                      `
                          : ""
                      }
                      <!-- END Bottom Note -->

                      <!-- Bottom Spacing -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0">
                        <tr>
                          <td style="padding-bottom: 40px;"></td>
                        </tr>
                      </table>
                      <!-- END Bottom Spacing -->
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}

export default buildEmailTemplate;
