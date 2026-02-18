export const RegexCheck = {
    isValidId: (id) => {
        return /^[A-Za-z0-9]{5}\.[a-z0-9]{1,10}$/.test(id);
    },
    isValidName: (name) => {
        return /^[A-Za-z0-9._- ]{1,50}$/.test(name);
    }
};