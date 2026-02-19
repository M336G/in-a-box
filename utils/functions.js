import { randomBytes } from "crypto";
import detect from "detect-file-type";
import { appendFile } from "node:fs/promises";
import { join } from "node:path";

const LOG_FILE_PATH = join(__dirname, "..", "logs.txt");

export const log = {
    /**
     * Log an error message to the console and append to the log file
     * @param {...any} data - Values to log
     * @returns {Promise<void>}
     **/
    error: async (...data) => {
        const logMessage = `[ERROR] ${data.join(" ")}`;

        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
        console.error("[ERROR]", ...data);
    },

    /**
     * Log a warning message to the console and append to the log file
     * @param {...any} data - Values to log
     * @returns {Promise<void>}
     **/
    warn: async (...data) => {
        const logMessage = `[WARN] ${data.join(" ")}`;

        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
        console.warn("[WARN]", ...data);
    },

    /**
     * Log an informational message to the console and append to the log file
     * @param {...any} data - Values to log
     * @returns {Promise<void>}
     **/
    info: async (...data) => {
        const logMessage = `[INFO] ${data.join(" ")}`;

        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
        console.info("[INFO]", ...data);
    },

    /**
     * Log a debug message to the console and append to the log file
     * @param {...any} data - Values to log
     * @returns {Promise<void>}
     **/
    debug: async (...data) => {
        const logMessage = `[DEBUG] ${data.join(" ")}`;

        await appendFile(LOG_FILE_PATH, `${logMessage}\n`, "utf8");
        console.debug("[DEBUG]", ...data);
    }
};

/**
 * Get the IP of a client from a request's headers
 * @param {Record<string, string | undefined>} headers - HTTP request headers
 * @returns {string | null} - The client's IP or null if none found
 **/
export function getIpFromHeaders(headers = {}) {
    return headers["cf-connecting-ip"]
        || headers["x-real-ip"]
        || headers["x-forwarded-for"]?.split(",")[0]?.trim()
        || null;
}

/**
 * Generate a random alphanumerical ID
 * @param {number} [length] - The length of the random ID to generate
 * @returns {string} - The generated random ID
 **/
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

/**
 * Get a file's extension and MIME type
 * @param {string} inputPath - Path to the file to analyze
 * @returns {Promise<{ext: string, mime: string} | null>} - The file type info or null if unknown
 **/
export async function getFileType(inputPath) {
    return new Promise((resolve, reject) => {
        detect.fromFile(inputPath, (error, result) => {
            if (error)
                return reject(error);
            return resolve(result);
        });
    });
}