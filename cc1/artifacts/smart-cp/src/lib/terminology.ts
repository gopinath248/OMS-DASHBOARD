export function toResourceTerminology(message: string) {
  return message.replace(/\bemployees?\b/gi, (word) => {
    const replacement = word.toLowerCase() === "employees" ? "resources" : "resource";
    if (word === word.toUpperCase()) return replacement.toUpperCase();
    return word[0] === word[0].toUpperCase()
      ? replacement[0].toUpperCase() + replacement.slice(1)
      : replacement;
  });
}
