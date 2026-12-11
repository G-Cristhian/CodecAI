export const hasControlCharacters = (value: string): boolean => /[\u0000-\u001f\u007f-\u009f]/u.test(value);
