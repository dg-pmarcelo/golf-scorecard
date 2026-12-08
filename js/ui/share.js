// Saving a file from the app. On iPhone this opens the share sheet (Save to Files / iCloud Drive,
// AirDrop, Mail); where file sharing isn't supported it downloads the file instead.
import { el } from './dom.js';

/** @typedef {'shared' | 'downloaded' | 'cancelled'} SaveResult */

function download(file) {
  const url = URL.createObjectURL(file);
  const a = el('a', { href: url, download: file.name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * @param {string} text
 * @param {string} name  file name, e.g. golf-scorecard-2026-12-08.json
 * @param {string} type  MIME type
 * @returns {Promise<SaveResult>}
 */
export async function saveFile(text, name, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      // The golfer closed the share sheet.
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Sharing failed for another reason (e.g. not allowed here); fall back to a download.
    }
  }
  download(file);
  return 'downloaded';
}

/** Today's date for file names, YYYY-MM-DD in local time. */
export function fileDate(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
