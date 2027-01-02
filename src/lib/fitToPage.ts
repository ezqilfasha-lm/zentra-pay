export function fitToPage(content: { width: number; height: number }, page: { width: number; height: number }) {
  const scale = Math.min(page.width / content.width, page.height / content.height);
  const width = content.width * scale;
  return { x: (page.width - width) / 2, width, height: content.height * scale };
}
