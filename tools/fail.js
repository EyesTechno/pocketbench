// An error meant for the person using the tool, in each language.
export const fail = (en, es) => Object.assign(new Error(en), { text: { en, es } });
