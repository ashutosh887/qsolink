// Vercel function for POST /api/key: runs the same handler as the local server (src/server.ts).
import { createHandler } from "../src/server.ts";

export default createHandler();
