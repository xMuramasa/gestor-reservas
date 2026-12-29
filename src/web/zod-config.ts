import { config } from "zod";

// Zod otherwise tries out `new Function`, which the Content-Security-Policy blocks and reports.
// Imported first, because it has to run before any schema is created.
config({ jitless: true });
