export const RegexCheck = {
    isValidId: (id) => {
        return (/^[A-Za-z0-9]{5}\.[a-z0-9]{1,10}$/.test(id));
    },
    isValidName: (name) => {
        if (name.length > 255)
            return false;

        const parts = name.split(".");
        if (parts.length < 2)
            return false;
        
        const ext = parts[parts.length - 1];
        if (!/^[a-z0-9]{2,10}$/.test(ext))
            return false;
        
        const filenameParts = parts.slice(0, -1).join(".");
        if (!/^[A-Za-z0-9_.-]{1,245}$/.test(filenameParts))
            return false;
        
        return true;
    }
};