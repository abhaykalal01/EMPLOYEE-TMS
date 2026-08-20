// Resolve hook: maps "@/foo/bar" -> backend/src/foo/bar(.js|.cjs|/index.js),
// mirroring the "@/*" -> "src/*" alias from the original Next.js jsconfig.
import { statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "src");

function isFile(candidate) {
    try {
        return statSync(candidate).isFile();
    } catch {
        return false;
    }
}

export function resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
        const base = path.join(SRC_DIR, specifier.slice(2));
        const candidates = [base, `${base}.js`, `${base}.cjs`, path.join(base, "index.js")];

        for (const candidate of candidates) {
            if (isFile(candidate)) {
                return nextResolve(pathToFileURL(candidate).href, context);
            }
        }

        throw new Error(`Cannot resolve alias import "${specifier}" (looked under ${SRC_DIR})`);
    }

    return nextResolve(specifier, context);
}
