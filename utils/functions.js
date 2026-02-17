import { randomBytes } from "crypto";
import detect from "detect-file-type";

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