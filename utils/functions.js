import { randomBytes, subtle } from "crypto";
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
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await subtle.encrypt(
        { name: "AES-GCM", iv },
        global.ENCRYPTION_KEY,
        data
    );

    const result = new Uint8Array(12 + encrypted.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(encrypted), 12);

    return result;
}

export async function decryptFile(data) {
    const decrypted = await subtle.decrypt(
        { name: "AES-GCM", iv: data.slice(0, 12) },
        global.ENCRYPTION_KEY,
        data.slice(12)
    );

    return decrypted;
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