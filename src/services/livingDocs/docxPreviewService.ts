// Renders real .docx binary Blobs in the browser using docx-preview.
// Never uses fake HTML generators or mutates the Blob.

import { renderAsync } from 'docx-preview';

export async function renderDocxBlobPreview(
  blob: Blob | ArrayBuffer | Uint8Array,
  container: HTMLElement
): Promise<void> {
  // Destroy/clear previous preview cleanly so updates always reflect the new Blob
  container.replaceChildren();

  await renderAsync(blob, container, undefined, {
    inWrapper: true,
    hideWrapperOnPrint: false,
    ignoreWidth: false,
    ignoreHeight: false,
    ignoreFonts: false,
    breakPages: true,
    experimental: false,
    trimXmlDeclaration: true,
    renderHeaders: true,
    renderFooters: true,
    renderFootnotes: true,
    renderEndnotes: true,
    useBase64URL: true,
  });
}

export async function verifyDocxBlobRenderable(
  blob: Blob | ArrayBuffer | Uint8Array
): Promise<void> {
  if (typeof document === 'undefined') return;
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = '820px';
  host.setAttribute('aria-hidden', 'true');
  document.body.appendChild(host);
  try {
    await renderDocxBlobPreview(blob, host);
  } finally {
    host.remove();
  }
}
