// P0/T1: prove the extension loads on a 1688 page. Matches broadly on purpose;
// narrow to the real order detail URL after T3.
export default defineContentScript({
  matches: ["*://*.1688.com/*"],
  runAt: "document_start",
  main() {
    console.log("[cucbong] content script loaded", location.href);
  },
});
