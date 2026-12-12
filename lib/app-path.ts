// Use document navigations between the two cached pages. The editor changes
// steps with the History API inside /upload, without any server requests.
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const homePath = `${basePath}/`;
export const uploadPath = `${homePath}upload${process.env.NEXT_PUBLIC_TRAILING_SLASH === "true" ? "/" : ""}`;
