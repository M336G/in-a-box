export const RegexCheck = {
    isValidId: (id) => {
        return /^[A-Za-z0-9]{5}\.[a-z0-9]{1,10}$/.test(id);
    },
    isValidName: (name) => {
        return /^[\p{L}\p{N}\p{M}._\- '(),]+$/u.test(name);
    }
};
