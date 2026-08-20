// Registers a module resolver so the "@/..." import alias used by the original
// Next.js source files (models, services, lib) keeps working unchanged in Node.
import { register } from "node:module";

register(new URL("./alias-loader.mjs", import.meta.url));
