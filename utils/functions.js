import { randomBytes } from "crypto";
import detect from "detect-file-type";
import { appendFile } from "node:fs/promises";
import { join } from "node:path";

const LOG_FILE_PATH = join(__dirname, "..", "logs.txt");

export const log = {
    error: async (message, error) => {
        const logMessage = `[ERROR] ${message} ${error || ""}`.trim();

        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
        console.error(logMessage);
    },

    warn: async (message, warn) => {
        const logMessage = `[WARN] ${message} ${warn || ""}`.trim();

        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, 'utf8');
        console.warn(logMessage);
    },

    info: async (message, info) => {
        const logMessage = `[INFO] ${message} ${info || ""}`.trim();

        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
        console.info(logMessage);
    },

    debug: async (message, debug) => {
        const logMessage = `[DEBUG] ${message} ${debug || ""}`.trim();
        
        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
        console.info(logMessage);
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