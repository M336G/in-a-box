import { randomBytes } from "crypto";
import detect from "detect-file-type";
import { appendFile } from "node:fs/promises";
import { join } from "node:path";

const LOG_FILE_PATH = join(__dirname, "..", "logs.txt");

export const log = {
    error: async (message, error) => {
        const logMessage = `[ERROR] ${message} ${error || ""}`.trim();
        try {
            await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
            console.error(logMessage);
        } catch (error) {
            console.error("Failed to write error log:", error);
        }
    },

    warn: async (message, warn) => {
        const logMessage = `[WARN] ${message} ${warn || ""}`.trim();
        try {
            await appendFile(LOG_FILE_PATH, `${logMessage}\n`, 'utf8');
            console.warn(logMessage);
        } catch (error) {
            console.error("Failed to write warn log:", error);
        }
    },

    info: async (message, info) => {
        const logMessage = `[INFO] ${message} ${info || ""}`.trim();
        try {
            await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
            console.info(logMessage);
        } catch (error) {
            console.error("Failed to write info log:", error);
        }
    },

    debug: async (message, debug) => {
        const logMessage = `[DEBUG] ${message} ${debug || ""}`.trim();
        try {
            await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
            console.info(logMessage);
        } catch (error) {
            console.error("Failed to write debug log:", error);
        }
    }
};

export function getIpFromHeaders(headers = {}) {
    return headers["cf-connecting-ip"]
        || headers["x-real-ip"]
        || headers["x-forwarded-for"]?.split(",")[0]?.trim()
        || null;
}

export function generateRandomId(length = 5) {
    const charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const charsetLength = charset.length;
    const bytes = randomBytes(length);

    let auth = "";
    for (let i = 0; i < length; i++) {
        const index = bytes[i] % charsetLength;
        auth += charset[index];
    }
    return auth;
}

export async function getFileType(inputPath) {
    return new Promise((resolve, reject) => {
        detect.fromFile(inputPath, (error, result) => {
            if (error)
                return reject(error);
            return resolve(result);
        });
    });
}

export function checkToken(token) {
    if (process.env.TOKEN) {
        if (token === `Bearer ${process.env.TOKEN}`)
            return true;
        else return false;
    } else {
        return true;
    }
}