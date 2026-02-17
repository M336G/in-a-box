import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import detect from "detect-file-type";

export function getIpFromHeaders(headers = {}) {
    return headers["CF-Connecting-IP"]
        || headers["X-Real-IP"]
        || headers["X-Forwarded-For"]?.split(",")[0]?.trim()
        || null;
}

export function generateRandomFileId(ext, length = 5) {
    return `${generateRandomId(length)}.${ext}`;
}

function generateRandomId(length = 5) {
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

export async function encryptFile(data) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", global.ENCRYPTION_KEY, iv);

    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return Buffer.concat([iv, authTag, encrypted]);
}

export async function decryptFile(data) {
    const iv = data.slice(0, 12);
    const authTag = data.slice(12, 28);
    const ciphertext = data.slice(28);

    const decipher = createDecipheriv("aes-256-gcm", global.ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export async function getFileType(data) {
    return new Promise((resolve, reject) => {
        detect.fromBuffer(data, (error, result) => {
            if (error)
                return reject(error);
            return resolve(result);
        });
    });
}

export function checkToken(token) {
    if (process.env.TOKEN) {
        if (token == `Bearer ${process.env.TOKEN}`) return true;
        else return false;
    } else {
        return true;
    }
}