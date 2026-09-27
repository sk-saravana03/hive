import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

// Configure worker for Vite browser environments
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
  } catch (err) {
    console.warn('PDF worker URL init fallback:', err);
  }
}

/**
 * Extracts page count and renders previews for each page of a PDF file using an offscreen canvas.
 * @param {File | Blob | ArrayBuffer} fileOrBuffer
 * @param {number} maxPages - Max pages to render previews for (defaults to 15)
 * @returns {Promise<{ pageCount: number, pages: Array<{ pageNumber: number, previewUrl: string }> }>}
 */
export async function generatePdfPreviews(fileOrBuffer, maxPages = 15) {
  try {
    let arrayBuffer;
    if (fileOrBuffer instanceof ArrayBuffer) {
      arrayBuffer = fileOrBuffer;
    } else if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === 'function') {
      arrayBuffer = await fileOrBuffer.arrayBuffer();
    } else if (fileOrBuffer && typeof FileReader !== 'undefined') {
      arrayBuffer = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(fileOrBuffer);
      });
    } else {
      return { pageCount: 1, pages: [] };
    }

    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      useSystemFonts: true
    });

    const pdf = await loadingTask.promise;
    const numPages = pdf.numPages || 1;
    const pagesToRender = Math.min(numPages, maxPages);
    const pages = [];

    for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
      try {
        const page = await pdf.getPage(pageNum);
        const unscaledViewport = page.getViewport({ scale: 1.0 });
        const targetWidth = 640;
        const scale = targetWidth / (unscaledViewport.width || 640);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        const renderContext = {
          canvasContext: context,
          viewport: viewport
        };

        await page.render(renderContext).promise;
        const previewUrl = canvas.toDataURL('image/jpeg', 0.85);

        pages.push({
          pageNumber: pageNum,
          previewUrl
        });
      } catch (pageErr) {
        console.warn(`Failed rendering preview for PDF page ${pageNum}:`, pageErr);
      }
    }

    return {
      pageCount: numPages,
      pages
    };
  } catch (err) {
    console.warn('PDF preview extraction failed, proceeding with fallback:', err);
    return {
      pageCount: 1,
      pages: []
    };
  }
}

