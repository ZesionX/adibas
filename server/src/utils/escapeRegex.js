// Escapes every regex metacharacter so user input is matched literally.
export function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
