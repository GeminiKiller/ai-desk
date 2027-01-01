// Handing over a photo or a document: making it ready, and taking out its words for whoever cannot
// open it.
import { textOf } from './word.js';
import { endingOf, kindOf } from './files.js';

export const MOST = 25_000_000;
const MOST_WORDS = 60_000;

// The words in the files, for the AI. Word, Excel and PowerPoint files always bring theirs along.
// Plain text only does for someone who cannot open files.
export async function wordsIn(files, talks) {
  const out = [];
  for (const f of files) {
    let text = '';
    try { text = ['text', 'table'].includes(kindOf(f.name)) || endingOf(f.name) === 'html' ? (talks ? await f.slice(0, MOST_WORDS * 3).text() : '') : await textOf(f); } catch { /* they open it themselves */ }
    if (text.trim()) out.push(`# ${f.name}\n\n${text.length > MOST_WORDS ? `${text.slice(0, MOST_WORDS)}\n\n(This is the beginning. The file goes on.)` : text.trim()}`);
  }
  return out.join('\n\n').slice(0, MOST_WORDS * 4);
}

// Photos from an iPhone come in a kind that the AI cannot see. Browsers on a Mac can turn them into
// an ordinary one.
export async function ready(file) {
  if (!/^(heic|heif)$/.test(endingOf(file.name))) return file;
  try {
    const pic = await createImageBitmap(file), c = document.createElement('canvas'), part = Math.min(1, 3000 / Math.max(pic.width, pic.height));
    c.width = pic.width * part; c.height = pic.height * part;
    c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height);
    const blob = await new Promise((yes) => c.toBlob(yes, 'image/jpeg', 0.9));
    return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
  } catch { throw new Error(`${file.name} is a kind of photo that only iPhones and Macs can show. Save it as JPG first.`); }
}

// What was dropped, without folders.
export function droppedFiles(app, data) {
  const folders = [...data.items].filter((i) => i.webkitGetAsEntry?.()?.isDirectory).length;
  if (folders) app.note('Folders cannot be handed over. Open it, and drop the files that are in it.', true);
  return [...data.files].filter((f, i) => !data.items[i]?.webkitGetAsEntry?.()?.isDirectory);
}
