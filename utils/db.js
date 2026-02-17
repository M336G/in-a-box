import { db } from "./initDb.js";

export const Database = {
    fileIdExists: (id) => {
        return !!db.prepare("SELECT 1 FROM files WHERE id = ?").get(id);
    },
    getFileInfo: (id) => {
        const fileInfo = db.prepare("SELECT name, type, expiresOn FROM files WHERE id = ?").get(id);

        return fileInfo;
    },
    addFile: (id, name, type, ip, expiration) => {
        const now = Date.now();
        const expiresOn = now + expiration * 60 * 60 * 1000;

        const result = db.prepare("INSERT INTO files (id, name, type, ip, createdOn, expiresOn) VALUES (?, ?, ?, ?, ?, ?)").run(id, name, type, ip, now, expiresOn);
        
        if (result.changes <= 0)
            throw new Error(`Could not add "${id}" to the database!`);
    },
    deleteFile: (id) => {
        const result = db.prepare("DELETE FROM files WHERE id = ?").run(id);
        
        if (result.changes <= 0)
            throw new Error(`Could not delete "${id}" from the database!`);
    },

    getExpiredFiles: () => {
        return db.prepare("SELECT id FROM files WHERE expiresOn < ?").all(Date.now()).map(row => row.id);
    }
};