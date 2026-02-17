import { Elysia, file } from "elysia";
import { cors } from "@elysiajs/cors";
import { join, isAbsolute } from "node:path";
import { existsSync } from "node:fs";

import { Database } from "./utils/db.js";
import { checkToken, decryptFile, encryptFile, generateRandomFileId, getFileType, getIpFromHeaders } from "./utils/functions.js";
import { RegexCheck } from "./utils/security.js";

const TOKEN = process.env.TOKEN;

const STORAGE_DIRECTORY = process.env.STORAGE_DIRECTORY ? (isAbsolute(process.env.STORAGE_DIRECTORY) ? process.env.STORAGE_DIRECTORY : join(process.cwd(), process.env.STORAGE_DIRECTORY)) : null;
if (!STORAGE_DIRECTORY || !existsSync(STORAGE_DIRECTORY)) {
    console.error("No STORAGE_DIRECTORY environment variable set");
    process.exit(1);
}

(async () => {
    const encryptionKeyFile = Bun.file(".key");

    let rawKey;

    if (!await encryptionKeyFile.exists()) {
        rawKey = crypto.getRandomValues(new Uint8Array(32));
        await Bun.write(".key", rawKey);
    } else {
        rawKey = new Uint8Array(await encryptionKeyFile.bytes());
    }

    global.ENCRYPTION_KEY = await crypto.subtle.importKey(
        "raw",
        rawKey,
        { name: "AES-GCM" },
        false,
        ["encrypt", "decrypt"]
    );
})();

new Elysia({ serve: { maxRequestBodySize: 1024 * 1024 * 1024 } }) // 1 GB upload limit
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
        if (!RegexCheck.isValidId(fileId) || !Database.fileIdExists(fileId))
            return status(404, "This file does not exist!");

        const fileInfo = Database.getFileInfo(fileId);

        set.headers["Content-Disposition"] = `attachment; filename="${fileInfo.name || fileId}"`;
        set.headers["Content-Type"] = fileInfo.type;
        set.headers["Cache-Control"] = `public, max-age=${Math.floor((fileInfo.expiresOn - Date.now()) / 1000)}`;
        
        return decryptFile(await Bun.file(join(STORAGE_DIRECTORY, fileId)).bytes());
    })

    .delete("/:fileId", async ({ params: { fileId }, headers: { authorization }, status }) => {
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
    })

    .post("/upload", async ({ server, request, body: { file, expiration } = {}, headers, status }) => {
        if (!file)
            return status(400, "You have not uploaded any file!");

        if (!expiration)
            return status(400, "You have not set any expiration!");

        expiration = Number(expiration) || null;

        if (![1, 12, 24, 48].includes(expiration))
            return status(400, "You may only set a 1h, 12h, 24h or 48h expiration!");

        let name = RegexCheck.isValidName(file.name) ? file.name : null;

        file = await file.bytes();

        let { ext, mime } = await getFileType(file);
        if (!ext || !mime)
            ext, mime = "txt", "text/plain; charset=utf-8";

        let fileId = generateRandomFileId(ext, 5);
        while (Database.fileIdExists(fileId))
            fileId = generateRandomFileId(ext, 5);

        const filePath = join(STORAGE_DIRECTORY, fileId);
        const ip = getIpFromHeaders(headers) || server?.requestIP(request)?.address || "unknown";

        try {
            await Bun.write(filePath, await encryptFile(file));
            Database.addFile(fileId, name, mime, ip, expiration);

            console.log(`New file "${fileId}" uploaded by ${ip} for ${expiration} hours!`);
            return `https://inabox.moe/${fileId}`;
        } catch (error) {
            await Bun.file(filePath).delete().catch(() => {});
            try { Database.deleteFile(fileId) } catch { };

            console.error(`Failed to upload "${fileId}",`, error);
            return status(500, { success: false, cause: "Failed uploading your file..." });
        }
    })

    .listen(Number(process.env.PORT) || 9832, ({ hostname, port }) =>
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
    const successRate = { success : 0, fail: 0 };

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