import { Elysia, file } from "elysia";
import { cors } from "@elysiajs/cors";
import { join, isAbsolute } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { rename, stat } from "node:fs/promises";

import { Database } from "./utils/db.js";
import { checkToken, generateRandomId, getFileType, getIpFromHeaders, log } from "./utils/functions.js";
import { RegexCheck } from "./utils/security.js";

const TOKEN = process.env.TOKEN;

const STORAGE_DIRECTORY = process.env.STORAGE_DIRECTORY ? (isAbsolute(process.env.STORAGE_DIRECTORY) ? process.env.STORAGE_DIRECTORY : join(process.cwd(), process.env.STORAGE_DIRECTORY)) : null;
if (!STORAGE_DIRECTORY || !existsSync(STORAGE_DIRECTORY)) {
    log.error("No STORAGE_DIRECTORY environment variable set");
    process.exit(1);
}

const TEMP_DIRECTORY = join(STORAGE_DIRECTORY, "temp");

if (!existsSync(TEMP_DIRECTORY))
    mkdirSync(TEMP_DIRECTORY);

new Elysia({ serve: { maxRequestBodySize: 1024 * 1024 * 1024 } }) // 1 GB upload limit
    .get("/", file(join(__dirname, "website", "index.html")))
    .get("/css/main.css", file(join(__dirname, "website", "css", "main.css")))
    .get("/js/main.js", file(join(__dirname, "website", "js", "main.js")))
    .get("/js/dropzone.min.js", file(join(__dirname, "website", "js", "dropzone.min.js")))
    .get("/robots.txt", file(join(__dirname, "website", "robots.txt")))
    .get("/sitemap.xml", file(join(__dirname, "website", "sitemap.xml")))
    .get("/apple-touch-icon.png", file(join(__dirname, "website", "apple-touch-icon.png")))
    .get("/favicon-96x96.png", file(join(__dirname, "website", "favicon-96x96.png")))
    .get("/favicon.ico", file(join(__dirname, "website", "favicon.ico")))
    .get("/favicon.svg", file(join(__dirname, "website", "favicon.svg")))
    .get("/site.webmanifest", file(join(__dirname, "website", "site.webmanifest")))
    .get("/web-app-manifest-192x192.png", file(join(__dirname, "website", "web-app-manifest-192x192.png")))
    .get("/web-app-manifest-512x512.png", file(join(__dirname, "website", "web-app-manifest-512x512.png")))
    .get("/files/in-a-box.sxcu", file(join(__dirname, "website", "files", "in-a-box.sxcu")))

    .use(cors())

    .get("/:fileId", async ({ params: { fileId }, status, set }) => {
        try {
            if (!RegexCheck.isValidId(fileId) || !Database.fileIdExists(fileId))
                return status(404, "This file does not exist!");

            const fileInfo = Database.getFileInfo(fileId);

            set.headers["Content-Disposition"] = `attachment; filename="${fileInfo.name || fileId}"`;
            set.headers["Cache-Control"] = `public, max-age=${Math.floor((fileInfo.expiresOn - Date.now()) / 1000)}`;

            return file(join(STORAGE_DIRECTORY, fileId));
        } catch (error) {
            log.error(`GET /:fileId failed:`, error.stack || error);
            return status(500, "An unknown error occured; please try again later.");
        }
    })

    .delete("/:fileId", async ({ params: { fileId }, headers: { authorization }, status }) => {
        try {
            if (!TOKEN || !checkToken(authorization))
                return status(401, "You are not allowed to access this!");

            if (!RegexCheck.isValidId(fileId) || !Database.fileIdExists(fileId))
                return status(404, "This file does not exist!");

            try {
                await Bun.file(join(STORAGE_DIRECTORY, fileId)).delete();
                Database.deleteFile(fileId);

                log.info(`Deleted ${fileId}!`);
                return `Successfully deleted "${fileId}"!`;
            } catch (error) {
                log.error(`Failed deleting "${fileId}":`, error);
                return `Failed to delete ${fileId}...`;
            }
        } catch (error) {
            log.error(`DELETE /:fileId failed:`, error.stack || error);
            return status(500, "An unknown error occured; please try again later.");
        }
    })

    .post("/upload", async ({ server, request, body: { file, expiration } = {}, headers, status }) => {
        try {
            if (!file || !file.size)
                return status(400, "You have not uploaded any file!");

            if (!expiration)
                return status(400, "You have not set any expiration!");

            expiration = Number(expiration) || null;

            if (![1, 12, 24, 48].includes(expiration))
                return status(400, "You may only set a 1h, 12h, 24h or 48h expiration!");

            let name = RegexCheck.isValidName(file.name) ? file.name : null;
            const ip = getIpFromHeaders(headers) || server?.requestIP(request)?.address || "unknown";

            let fileId = `${generateRandomId(5)}.tmp`;
            const tempPath = join(STORAGE_DIRECTORY, "temp", fileId);
            let fullPath;

            try {
                await Bun.write(tempPath, file);

                let { ext = null } = await getFileType(tempPath) || {};
                if (!ext)
                    ext = "txt";

                fileId = fileId.replace(".tmp", `.${ext}`);
                while (Database.fileIdExists(fileId))
                    fileId = `${generateRandomId(5)}.${ext}`;
                fullPath = join(STORAGE_DIRECTORY, fileId);

                await rename(tempPath, fullPath);
                Database.addFile(fileId, name, ip, expiration);

                log.info(`New file "${fileId}" uploaded by ${ip} for ${expiration} hour(s)!`);
                return `https://inabox.moe/${fileId}`;
            } catch (error) {
                await Bun.file(tempPath).delete().catch(() => { });
                if (fullPath) await Bun.file(fullPath).delete().catch(() => { });
                try { Database.deleteFile(fileId) } catch { };

                log.error(`Failed to upload "${fileId}":`, error.stack || error);
                return status(500, "Failed uploading your file...");
            }
        } catch (error) {
            log.error(`POST /upload failed:`, error.stack || error);
            return status(500, "An unknown error occured; please try again later.");
        }
    })

    .listen({ port: Number(process.env.PORT) || 9832, idleTimeout: 60 }, ({ hostname, port }) =>
        log.info(`Server running on http://${hostname}:${port}/`)
    );

process.on("unhandledRejection", async (reason, promise) => {
    log.error(reason.stack || reason);
    // process.exit(1);
});

process.on("uncaughtException", async (error) => {
    log.error(error.stack || error);
    // process.exit(1);
});

setInterval(async () => {
    const files = Database.getExpiredFiles();
    const successRate = { success: 0, fail: 0 };

    for (const file of files) {
        try {
            await Bun.file(join(STORAGE_DIRECTORY, file)).delete();
            Database.deleteFile(file);
            successRate.success++;
        } catch (error) {
            log.error(`Failed to cleanup expired file "${file}":`, error.stack || error);
            successRate.fail++;
        }
    }

    if (files.length > 0)
        log.info(`Cleaned up ${successRate.success}/${files.length} expired files (${successRate.fail} fail(s))`);
}, 60_000);

const LOG_FILE_PATH = join(__dirname, "logs.txt");

setInterval(async () => {
    try {
        if (await Bun.file(LOG_FILE_PATH).exists()) {
            const stats = await stat(LOG_FILE_PATH);
            if (Date.now() - stats.mtimeMs > (3 * 31 * 24 * 60 * 60 * 1000)) {
                // Rotate logs every 3 months
                await rename(LOG_FILE_PATH, join(__dirname, "logs.old.txt"));
                console.info("Logs rotated!");
            }
        }
    } catch (error) {
        console.error("Failed to rotate logs:", error.stack || error);
    }
}, 300_000);