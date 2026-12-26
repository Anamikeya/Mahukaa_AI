/** Only ever sends people to a page on this site after login. */
export const safeNext = (n: unknown) => (typeof n === "string" && /^\/(?![/\\])[\w\-/?=&]*$/.test(n) ? n : "/tryon");
