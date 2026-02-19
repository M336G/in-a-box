import { Elysia, file, t } from "elysia";
import { cors } from "@elysiajs/cors";
import { bearer } from "@elysiajs/bearer";
import { join, isAbsolute } from "node:path";
import { exists, mkdir, rename, stat } from "node:fs/promises";

import { Database } from "./utils/db.js";
import { log, getIpFromHeaders, generateRandomId, getFileType } from "./utils/functions.js";
import { RegexCheck } from "./utils/security.js";
import { fileTypeFromFile } from "file-type";

/*
    INTIALIZATION
*/

// Define all of the major variables here (mainly from environment variables)
let PORT = process.env.PORT;
const TOKEN = process.env.TOKEN;
let MAX_FILE_SIZE = process.env.MAX_FILE_SIZE;
const STORAGE_DIRECTORY = process.env.STORAGE_DIRECTORY ? (isAbsolute(process.env.STORAGE_DIRECTORY) ? process.env.STORAGE_DIRECTORY : join(__dirname, process.env.STORAGE_DIRECTORY)) : null;
const TEMP_DIRECTORY = join(STORAGE_DIRECTORY, "temp");

// Checks to make sure these variables are correct
(async () => {
    // Check if the PORT is supplied
    if (PORT) {
        PORT = Number(PORT);

        // Check if it's an integer
        if (!Number.isInteger(PORT)) {
            await log.error("The PORT you supplied must be a valid integer");
            process.exit(1);
        }

        // Check if it's between 0 and 65535
        if (port < 0 || port > 65535) {
            await log.error("The PORT must be between 0 and 65535");
            process.exit(1);
        }
    // If PORT is not supplied default to 9832
    } else {
        log.warn("No PORT supplied; defaulting to 9832");
        PORT = 9832;
    }

    // Check if the TOKEN is supplied
    if (TOKEN) {
        // Make sure the TOKEN is at least 8 characters long
        if (TOKEN.length < 8) {
            await log.error("The TOKEN must be at least 8 characters long");
            process.exit(1);
        }
        // If not, inform the person running this program that admin endpoints will be disabled
    } else {
        log.warn("No TOKEN supplied; admin endpoints disabled");
    }

    // Check if MAX_FILE_SIZE is supplied
    if (MAX_FILE_SIZE) {
        MAX_FILE_SIZE = Number(MAX_FILE_SIZE);

        // Check if it's an integer
        if (!Number.isInteger(MAX_FILE_SIZE)) {
            await log.error("The MAX_FILE_SIZE you supplied must be a valid integer");
            process.exit(1);
        }

        MAX_FILE_SIZE = MAX_FILE_SIZE * 1024 * 1024;
        log.info(`MAX_FILE_SIZE set to ${MAX_FILE_SIZE} GB`);
    // If MAX_FILE_SIZE is not supplied default to 1 GB
    } else {
        log.warn("No MAX_FILE_SIZE supplied; defaulting to 1 GB");
        PORT = 9832;
    }

    // Make sure STORAGE_DIRECTORY is supplied
    if (!STORAGE_DIRECTORY) {
        await log.error("No STORAGE_DIRECTORY environment variable set");
        process.exit(1);
    }

    // Create STORAGE_DIRECTORY if it doesn't exist yet
    if (!await exists(STORAGE_DIRECTORY)) {
        try {
            await mkdir(STORAGE_DIRECTORY);
        } catch (error) {
            await log.error("Failed to create the STORAGE_DIRECTORY (did not previously exist):", error.stack || error);
            process.exit(1);
        }
    }

    // Create TEMP_DIRECTORY if it doesn't exist yet
    if (!await exists(TEMP_DIRECTORY)) {
        try {
            await mkdir(TEMP_DIRECTORY);
        } catch (error) {
            await log.error("Failed to create a temporary directory for uploads. Please check your permissions (make sure they are applied recursively):", error.stack || error);
            process.exit(1);
        }
    }
})();

/*
    ELYSIA & REQUESTS HANDLING
*/

new Elysia({ serve: { maxRequestBodySize: MAX_FILE_SIZE } })
    // Static files for the actual frontend part
    .get("/", file(join("website", "index.html")))
    .get("/css/main.css", file(join("website", "css", "main.css")))
    .get("/js/main.js", file(join("website", "js", "main.js")))
    .get("/js/dropzone.min.js", file(join("website", "js", "dropzone.min.js")))
    .get("/robots.txt", file(join("website", "robots.txt")))
    .get("/sitemap.xml", file(join("website", "sitemap.xml")))
    .get("/apple-touch-icon.png", file(join("website", "apple-touch-icon.png")))
    .get("/favicon-96x96.png", file(join("website", "favicon-96x96.png")))
    .get("/favicon.ico", file(join("website", "favicon.ico")))
    .get("/favicon.svg", file(join("website", "favicon.svg")))
    .get("/site.webmanifest", file(join("website", "site.webmanifest")))
    .get("/web-app-manifest-192x192.png", file(join("website", "web-app-manifest-192x192.png")))
    .get("/web-app-manifest-512x512.png", file(join("website", "web-app-manifest-512x512.png")))
    .get("/files/in-a-box.sxcu", file(join("website", "files", "in-a-box.sxcu")))
    .get("/files/preview.webp", file(join("website", "files", "preview.webp")))

    // Allow any origin with CORS
    .use(cors())

    // Download a file from the server
    .get("/:fileId", async ({ params: { fileId }, status, set }) => {
        try {
            // If the file ID is invalid or if the file doesn't exist, return 404
            if (!RegexCheck.isValidId(fileId) || !Database.fileIdExists(fileId))
                return status(404, "This file does not exist!");

            // Get the file's name & expiration
            const { name, expiresOn } = Database.getFileInfo(fileId);

            // Set some specific headers (the "attachment" property is to avoid
            // people using In a box! as a HTTP server for .html files)
            set.headers["Content-Disposition"] = `attachment; filename="${name || fileId}"`;
            set.headers["Cache-Control"] = `public, max-age=${Math.floor((expiresOn - Date.now()) / 1000)}`;

            return file(join(STORAGE_DIRECTORY, fileId));
        } catch (error) {
            log.error(`GET /:fileId failed:`, error.stack || error);
            return status(500, "An unknown error occured; please try again later.");
        }
    })

    // Enable the bearer plugin (for the next endpoint)
    .use(bearer())

    // Delete a file from the server (admin endpoint)
    .delete("/:fileId", async ({ server, request, params: { fileId }, headers, status }) => {
        try {
            // If the file ID is invalid or if the file doesn't exist, return 404
            if (!RegexCheck.isValidId(fileId) || !Database.fileIdExists(fileId))
                return status(404, "This file does not exist!");

            // Get the client's IP (from headers first, otherwise fallback to what
            // Elysia can retrieve directly)
            const ip = getIpFromHeaders(headers) || server?.requestIP(request)?.address || "unknown";

            // Try deleting the file from the storage and then from the database
            try {
                await Bun.file(join(STORAGE_DIRECTORY, fileId)).delete();
                Database.deleteFile(fileId);

                log.info(`Deleted "${fileId}" (by ${ip})!`);
                return `Successfully deleted ${fileId}!`;
            } catch (error) {
                log.error(`Failed deleting "${fileId}":`, error);
                return `Failed to delete ${fileId}...`;
            }
        } catch (error) {
            log.error(`DELETE /:fileId failed:`, error.stack || error);
            return status(500, "An unknown error occured; please try again later.");
        }
    },
    {
        beforeHandle({ bearer, status }) {
            // If TOKEN isn't set or the TOKEN supplied in the Bearer is invalid,
            // return 401
            if (!TOKEN || bearer !== TOKEN)
                return status(401, "You are not allowed to access this!");
        }
    })

    // Upload a file to the server
    .post("/upload", async ({ server, request, body: { file, expiration } = {}, headers, status }) => {
        try {
            // Try getting the file's name, if it can & it's valid, it'll be used
            // to send back the file with its original name
            let name = RegexCheck.isValidName(file.name) ? file.name : null;

            // Get the client's IP (from headers first, otherwise fallback to what
            // Elysia can retrieve directly)
            const ip = getIpFromHeaders(headers) || server?.requestIP(request)?.address || "unknown";

            // Generate a fileId to upload the file temporarily first
            let fileId = `${generateRandomId(5)}.tmp`;
            const tempPath = join(STORAGE_DIRECTORY, "temp", fileId);

            // Initialize finalPath in case the catch line is called (to delete the
            // file(s) because it/they failed to upload)
            let finalPath;

            try {
                // Write the temporarily file
                await Bun.write(tempPath, file);

                // Get the file extension if possible, otherwise fallback to .txt
                let { ext = null } = await fileTypeFromFile(tempPath) || await getFileType(tempPath) || {};
                if (!ext)
                    ext = "txt";

                // Replace .tmp by the newly found extension
                fileId = fileId.replace(".tmp", `.${ext}`);

                // Make sure that fileId with that extension doesn't already exist
                // in the database (if it does then just regenerate the fileId)
                while (Database.fileIdExists(fileId))
                    fileId = `${generateRandomId(5)}.${ext}`;

                // Assemble the final file path
                finalPath = join(STORAGE_DIRECTORY, fileId);

                // Move the temporarily file to its final path & add the file to the
                // database with its id, its name, its uploader's ip & its expiration
                await rename(tempPath, finalPath);
                Database.addFile(fileId, name, ip, expiration);

                log.info(`New file "${fileId}" uploaded by ${ip} for ${expiration} hour(s)!`);
                return `https://inabox.moe/${fileId}`;
            } catch (error) {
                // If anything failed, try deleting both the temporary and the final
                // files as well as the database entry
                await Bun.file(tempPath).delete().catch(() => { });
                if (finalPath) await Bun.file(finalPath).delete().catch(() => { });
                try { Database.deleteFile(fileId) } catch { };

                log.error(`Failed to upload "${fileId}":`, error.stack || error);
                return status(500, "Failed uploading your file...");
            }
        } catch (error) {
            log.error(`POST /upload failed:`, error.stack || error);
            return status(500, "An unknown error occured; please try again later.");
        }
    },
    {
        body: t.Object({
            file: t.File({
                minSize: 1,
                maxSize: MAX_FILE_SIZE,
                error: "You must upload a file!"
            }),
            expiration: t.Transform(
                t.Union([
                    t.Literal("1"),
                    t.Literal("12"),
                    t.Literal("24"),
                    t.Literal("48")
                ], {
                    error: "You may only set a 1 hour, a 12 hours, a 24 hours or a 48 hours expiration!"
                })
            ).Decode(value => Number(value)).Encode(value => String(value))
        })
    })

    .listen({ port: PORT, idleTimeout: 60 }, ({ hostname, port }) =>
        log.info(`Server running on http://${hostname}:${port}/`)
    );

/*
    UNKNOWN ERRORS CATCHING
*/

process.on("unhandledRejection", async (reason, promise) => {
    log.error(reason.stack || reason);
    // process.exit(1);
});

process.on("uncaughtException", async (error) => {
    log.error(error.stack || error);
    // process.exit(1);
});

/*
    PERIODIC JOBS
*/

// Cleanup expired files every minute
setInterval(async () => {
    const files = Database.getExpiredFiles();

    if (files.length > 0) {
        const successRate = { success: 0, fail: 0 };

        // Iterate over every expired file found
        for (const file of files) {
            try {
                // Try to delete it from the storage and the database
                await Bun.file(join(STORAGE_DIRECTORY, file)).delete();
                Database.deleteFile(file);

                successRate.success++;
            } catch (error) {
                log.error(`Failed to cleanup expired file "${file}":`, error.stack || error);
                successRate.fail++;
            }
        }

        log.info(`Cleaned up ${successRate.success}/${files.length} expired files (${successRate.fail} fail(s))`);
    }
}, 60_000);

// Check if a logs rotation is needed every 5 minutes
setInterval(async () => {
    try {
        // Make sure logs.txt even exists first
        if (await Bun.file("logs.txt").exists()) {
            // Get info about it
            const stats = await stat("logs.txt");

            // If it's older than 6 months, rotate it
            if (Date.now() - stats.mtimeMs > (3 * 31 * 24 * 60 * 60 * 1000)) {
                // If logs.old.txt previously existed, it'll overwrite it
                await rename("logs.txt", "logs.old.txt");
                log.info("Logs rotated!");
            }
        }
    } catch (error) {
        log.error("Failed to rotate logs:", error.stack || error);
    }
}, 300_000);