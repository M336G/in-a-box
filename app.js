import { Elysia, file } from "elysia";
import { cors } from "@elysiajs/cors";
import { join, isAbsolute } from "node:path";
import { createReadStream, existsSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { randomBytes } from "crypto";

import { Database } from "./utils/db.js";
import { checkToken, decryptFile, encryptFile, generateRandomId, getFileType, getIpFromHeaders } from "./utils/functions.js";
import { RegexCheck } from "./utils/security.js";

const TEMP_DIRECTORY = join(__dirname, "data", "temp");

const TOKEN = process.env.TOKEN;

const STORAGE_DIRECTORY = process.env.STORAGE_DIRECTORY ? (isAbsolute(process.env.STORAGE_DIRECTORY) ? process.env.STORAGE_DIRECTORY : join(process.cwd(), process.env.STORAGE_DIRECTORY)) : null;
if (!STORAGE_DIRECTORY || !existsSync(STORAGE_DIRECTORY)) {
    console.error("No STORAGE_DIRECTORY environment variable set");
    process.exit(1);
}

(async () => {
    const encryptionKeyFile = Bun.file(".key");

    if (!await encryptionKeyFile.exists()) {
        global.ENCRYPTION_KEY = randomBytes(32);
        await Bun.write(".key", global.ENCRYPTION_KEY);
    } else {
        global.ENCRYPTION_KEY = Buffer.from(await encryptionKeyFile.bytes());
    }
})();

new Elysia({ serve: { maxRequestBodySize: 1024 * 1024 * 512 } }) // 512 MB upload limit
    .get("/", file(join(__dirname, "website", "index.html")))
    .get("/style.css", file(join(__dirname, "website", "style.css")))
    .get("/main.js", file(join(__dirname, "website", "main.js")))
    .get("/robots.txt", file(join(__dirname, "website", "robots.txt")))
    .get("/sitemap.xml", file(join(__dirname, "website", "sitemap.xml")))
    .get("/apple-touch-icon.png", file(join(__dirname, "website", "apple-touch-icon.png")))
    .get("/favicon-96x96.png", file(join(__dirname, "website", "favicon-96x96.png")))
    .get("/favicon.ico", file(join(__dirname, "website", "favicon.ico")))
    .get("/favicon.svg", file(join(__dirname, "website", "favicon.svg")))
    .get("/site.webmanifest", file(join(__dirname, "website", "site.webmanifest")))
    .get("/web-app-manifest-192x192.png", file(join(__dirname, "website", "web-app-manifest-192x192.png")))
    .get("/web-app-manifest-512x512.png", file(join(__dirname, "website", "web-app-manifest-512x512.png")))

    .use(cors())

    .get("/:fileId", async ({ params: { fileId }, status, set }) => {
        try {
            if (!RegexCheck.isValidId(fileId) || !Database.fileIdExists(fileId))
                return status(404, "This file does not exist!");

            const fileInfo = Database.getFileInfo(fileId);

            const tempPath = join(TEMP_DIRECTORY, fileId);
            const fullPath = join(STORAGE_DIRECTORY, fileId);

            try {
                await decryptFile(fullPath, tempPath);

                set.headers["Content-Disposition"] = `attachment; filename="${fileInfo.name || fileId}"`;
                set.headers["Cache-Control"] = `public, max-age=${Math.floor((fileInfo.expiresOn - Date.now()) / 1000)}`;
                set.headers["Content-Type"] = fileInfo.type;

                const fileStream = createReadStream(tempPath);

                fileStream.once("close", async () => await Bun.file(tempPath).delete());
                fileStream.once("error", async () => await Bun.file(tempPath).delete());

                return fileStream;
            } catch (error) {
                await Bun.file(tempPath).delete().catch(() => { });
                console.error(`Failed to return "${fileId}":`, error);
                return status(500, "Failed returning this file...");
            }
        } catch (error) {
            console.error(`GET /:fileId failed:`, error);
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

                console.log(`Deleted ${fileId}!`);
                return `Successfully deleted "${fileId}"!`;
            } catch (error) {
                console.error(`Failed deleting "${fileId}":`, error);
                return `Failed to delete ${fileId}...`;
            }
        } catch (error) {
            console.error(`DELETE /:fileId failed:`, error);
            return status(500, "An unknown error occured; please try again later.");
        }
    })

    .post("/upload", async ({ server, request, body: { file, expiration } = {}, headers, status }) => {
        try {
            if (!file)
                return status(400, "You have not uploaded any file!");

            if (!expiration)
                return status(400, "You have not set any expiration!");

            expiration = Number(expiration) || null;

            if (![1, 12, 24, 48].includes(expiration))
                return status(400, "You may only set a 1h, 12h, 24h or 48h expiration!");

            let name = RegexCheck.isValidName(file.name) ? file.name : null;
            const ip = getIpFromHeaders(headers) || server?.requestIP(request)?.address || "unknown";

            let fileId = `${generateRandomId(5)}.tmp`;
            const tempPath = join(TEMP_DIRECTORY, fileId);
            let fullPath;

            try {
                await Bun.write(tempPath, file);

                let { ext, mime } = await getFileType(tempPath);
                if (!ext || ext == "" || !mime || mime == "")
                    ext, mime = "txt", "text/plain; charset=utf-8";

                fileId = fileId.replace(".tmp", `.${ext}`);
                while (Database.fileIdExists(fileId))
                    fileId = `${generateRandomId(5)}.${ext}`;
                fullPath = join(STORAGE_DIRECTORY, fileId);

                await encryptFile(tempPath, fullPath);
                await Bun.file(tempPath).delete();

                Database.addFile(fileId, name, mime, ip, expiration);

                console.log(`New file "${fileId}" uploaded by ${ip} for ${expiration} hour(s)!`);
                return `https://inabox.moe/${fileId}`;
            } catch (error) {
                await Bun.file(tempPath).delete().catch(() => { });
                if (fullPath) await Bun.file(fullPath).delete().catch(() => { });
                try { Database.deleteFile(fileId) } catch { };

                console.error(`Failed to upload "${fileId}":`, error);
                return status(500, "Failed uploading your file...");
            }
        } catch (error) {
            console.error(`POST /upload failed:`, error);
            return status(500, "An unknown error occured; please try again later.");
        }
    })

    .listen({ port: Number(process.env.PORT) || 9832, idleTimeout: 60 }, ({ hostname, port }) =>
        console.log(`Server running on http://${hostname}:${port}/`)
    );

process.on("unhandledRejection", async (reason, promise) => {
    console.error(reason);
    // process.exit(1);
});

process.on("uncaughtException", async (error) => {
    console.error(error);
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
            console.error(`Failed to cleanup expired file "${file}":`, error);
            successRate.fail++;
        }
    }

    if (files.length > 0)
        console.log(`Cleaned up ${successRate.success}/${files.length} expired files (${successRate.fail} fail(s))`);
}, 60_000);

setInterval(async () => {
    const files = await readdir(TEMP_DIRECTORY);
    const successRate = { success: 0, fail: 0 };

    for (const file of files) {
        try {
            const fullPath = join(TEMP_DIRECTORY, file);
            const fileStat = await stat(fullPath);
            if (Date.now() - fileStat.mtimeMs > 1000 * 60 * 5) { // 5 minutes
                await Bun.file(fullPath).delete();
                successRate.success++;
            }
        } catch (error) {
            console.error(`Failed to cleanup temporary file "${file}":`, error);
            successRate.fail++;
        }
    }

    if (files.length > 0)
        console.log(`Cleaned up ${successRate.success}/${files.length} expired files (${successRate.fail} fail(s))`);
}, 60_000);