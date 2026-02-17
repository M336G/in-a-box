import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import { randomBytes, createCipheriv, createDecipheriv } from "crypto";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import detect from "detect-file-type";

export function getIpFromHeaders(headers = {}) {
    return headers["CF-Connecting-IP"]
        || headers["X-Real-IP"]
        || headers["X-Forwarded-For"]?.split(",")[0]?.trim()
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

export async function encryptFile(inputPath, outputPath) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", global.ENCRYPTION_KEY, iv);

    const wrapper = new Transform({
        transform(chunk, _encoding, callback) {
            callback(null, chunk);
        },
        flush(callback) {
            callback(null, cipher.getAuthTag());
        }
    });

    const writeStream = createWriteStream(outputPath);

    await new Promise((res, rej) =>
        writeStream.write(iv, err => err ? rej(err) : res())
    );

    await pipeline(
        createReadStream(inputPath),
        cipher,
        wrapper,
        writeStream
    );
}

export async function decryptFile(inputPath, outputPath) {
    const { size } = await fs.stat(inputPath);

    const headerBuf = Buffer.alloc(12);
    const authTagBuf = Buffer.alloc(16);

    const fd = await fs.open(inputPath, "r");
    await fd.read(headerBuf, 0, 12, 0);
    await fd.read(authTagBuf, 0, 16, size - 16);
    await fd.close();

    const decipher = createDecipheriv("aes-256-gcm", global.ENCRYPTION_KEY, headerBuf);
    decipher.setAuthTag(authTagBuf);

    await pipeline(
        createReadStream(inputPath, { start: 12, end: size - 17 }),
        decipher,
        createWriteStream(outputPath)
    );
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