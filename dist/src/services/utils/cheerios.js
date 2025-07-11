import * as cheerio from "cheerio";
export function extractHeader(html) {
    const $ = cheerio.load(html);
    return $("header").html() || "";
}
export function extractFooter(html) {
    const $ = cheerio.load(html);
    return $("footer").html() || "";
}
export function removeHeaderFooter(html) {
    const $ = cheerio.load(html);
    $("header").remove();
    $("footer").remove();
    return $.html();
}
//# sourceMappingURL=cheerios.js.map