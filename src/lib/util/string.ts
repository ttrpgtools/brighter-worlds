export function capitalize(word: string) {
  return word ? word[0].toUpperCase() + word.substring(1) : word;
}
