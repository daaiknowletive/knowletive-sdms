"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from "pdfjs-dist";

export interface PreviewPdfAttachment {
  id: string;
  original_filename: string;
  file_size: number;
  downloadUrl: string;
}

interface SubmissionPdfPreviewModalProps {
  isOpen: boolean;
  submissionKey: string;
  attachments: PreviewPdfAttachment[];
  activeAttachmentId: string | null;
  onSelectAttachment: (attachmentId: string) => void;
  onClose: () => void;
  studentLabel: string;
  maxMarks: number | string;
  marksValue: string;
  onMarksChange: (value: string) => void;
  feedbackValue: string;
  onFeedbackChange: (value: string) => void;
  statusValue: "EVALUATED" | "RETURNED";
  onStatusChange: (value: "EVALUATED" | "RETURNED") => void;
  onSubmitEvaluation: (event: FormEvent<HTMLFormElement>) => void;
  savingEvaluation: boolean;
  evaluationError?: string;
}

interface LoadedDocState {
  key: string;
  doc: PDFDocumentProxy;
  numPages: number;
  baseWidth: number;
  baseHeight: number;
}

interface LoadErrorState {
  key: string;
  message: string;
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  baseWidth: number;
  baseHeight: number;
  scrollContainer: HTMLDivElement | null;
  registerPageRef: (pageNumber: number, node: HTMLDivElement | null) => void;
}

function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
  baseWidth,
  baseHeight,
  scrollContainer,
  registerPageRef,
}: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 2);
  const [unscaledSize, setUnscaledSize] = useState<{ width: number; height: number }>({
    width: baseWidth,
    height: baseHeight,
  });
  const [pageError, setPageError] = useState<string | null>(null);

  const displayWidth = Math.max(1, Math.round(unscaledSize.width * scale));
  const displayHeight = Math.max(1, Math.round(unscaledSize.height * scale));

  const handleRef = useCallback(
    (node: HTMLDivElement | null) => {
      wrapperRef.current = node;
      registerPageRef(pageNumber, node);
    },
    [pageNumber, registerPageRef]
  );

  useEffect(() => {
    const node = wrapperRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsNearViewport(entry.isIntersecting);
        }
      },
      {
        root: scrollContainer,
        rootMargin: "450px 0px",
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [scrollContainer]);

  useEffect(() => {
    if (!isNearViewport) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    let pageProxy: PDFPageProxy | null = null;

    async function renderPage() {
      try {
        pageProxy = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const unscaledViewport = pageProxy.getViewport({ scale: 1 });
        setUnscaledSize((prev) =>
          Math.abs(prev.width - unscaledViewport.width) < 1 &&
          Math.abs(prev.height - unscaledViewport.height) < 1
            ? prev
            : {
                width: unscaledViewport.width || prev.width,
                height: unscaledViewport.height || prev.height,
              }
        );

        const viewport = pageProxy.getViewport({ scale });
        const targetWidth = Math.max(1, Math.floor(viewport.width));
        const targetHeight = Math.max(1, Math.floor(viewport.height));

        setPageError(null);

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${targetWidth}px`;
        canvas.style.height = `${targetHeight}px`;

        const transform =
          outputScale !== 1
            ? [outputScale, 0, 0, outputScale, 0, 0]
            : undefined;

        renderTask = pageProxy.render({
          canvas,
          viewport,
          transform,
        });
        await renderTask.promise;
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          "name" in err &&
          err.name === "RenderingCancelledException"
        ) {
          return;
        }
        if (!cancelled) {
          setPageError("Unable to render this page.");
        }
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Ignore already completed render tasks
        }
      }
      if (pageProxy) {
        try {
          pageProxy.cleanup();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [isNearViewport, pageNumber, pdfDoc, scale]);

  return (
    <div
      ref={handleRef}
      data-page-number={pageNumber}
      style={{
        width: `${displayWidth}px`,
        minHeight: `${displayHeight}px`,
      }}
      className="relative mx-auto overflow-hidden rounded-lg border border-slate-200/90 bg-white shadow-sm"
    >
      <div className="pointer-events-none absolute right-2.5 top-2.5 z-10 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-semibold text-white">
        Page {pageNumber}
      </div>

      {pageError ? (
        <div className="flex h-full min-h-[240px] items-center justify-center p-4 text-xs font-medium text-red-600">
          {pageError}
        </div>
      ) : isNearViewport ? (
        <canvas ref={canvasRef} className="block bg-white" />
      ) : (
        <div
          style={{ height: `${displayHeight}px` }}
          className="flex items-center justify-center bg-slate-50 text-xs text-slate-400"
        >
          Page {pageNumber}
        </div>
      )}
    </div>
  );
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.2;

export default function SubmissionPdfPreviewModal({
  isOpen,
  submissionKey,
  attachments,
  activeAttachmentId,
  onSelectAttachment,
  onClose,
  studentLabel,
  maxMarks,
  marksValue,
  onMarksChange,
  feedbackValue,
  onFeedbackChange,
  statusValue,
  onStatusChange,
  onSubmitEvaluation,
  savingEvaluation,
  evaluationError,
}: SubmissionPdfPreviewModalProps) {
  const modalShellRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const pdfBytesCacheRef = useRef<Map<string, Uint8Array>>(new Map());
  const blobUrlsRef = useRef<Set<string>>(new Set());

  const [loadedDoc, setLoadedDoc] = useState<LoadedDocState | null>(null);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [zoomMode, setZoomMode] = useState<"fit" | "custom">("fit");
  const [customScale, setCustomScale] = useState<number>(1.0);
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");
  const [showEvalPanel, setShowEvalPanel] = useState<boolean>(true);
  const [mobileTab, setMobileTab] = useState<"pdf" | "evaluate">("pdf");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const activeAttachment = useMemo(() => {
    if (!attachments.length) return null;
    return (
      attachments.find((item) => item.id === activeAttachmentId) ??
      attachments[0]
    );
  }, [attachments, activeAttachmentId]);

  const activeKey = useMemo(() => {
    if (!isOpen || !activeAttachment) return "";
    return `${submissionKey}:${activeAttachment.id}:${reloadNonce}`;
  }, [isOpen, submissionKey, activeAttachment, reloadNonce]);

  const setScrollRef = useCallback((node: HTMLDivElement | null) => {
    scrollContainerRef.current = node;
    setScrollElement(node);
  }, []);

  const registerPageRef = useCallback(
    (pageNumber: number, node: HTMLDivElement | null) => {
      if (node) {
        pageRefs.current.set(pageNumber, node);
      } else {
        pageRefs.current.delete(pageNumber);
      }
    },
    []
  );

  // Clear cached PDFs and revoke any temporary Blob URLs when submission changes or unmounts.
  useEffect(() => {
    const cache = pdfBytesCacheRef.current;
    const blobSet = blobUrlsRef.current;
    return () => {
      cache.clear();
      for (const url of blobSet) {
        URL.revokeObjectURL(url);
      }
      blobSet.clear();
    };
  }, [submissionKey]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        } else if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, isFullscreen, onClose]);

  useEffect(() => {
    if (!scrollElement || typeof ResizeObserver === "undefined") return;

    const updateWidth = () => {
      const nextWidth = scrollElement.clientWidth;
      if (nextWidth > 0) {
        setContainerWidth(nextWidth);
      }
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(scrollElement);
    return () => observer.disconnect();
  }, [scrollElement, showEvalPanel, mobileTab, isFullscreen]);

  // Fetch authenticated PDF once per attachment + load via PDF.js cleanly.
  useEffect(() => {
    if (!isOpen || !activeAttachment || !activeKey) return;

    const controller = new AbortController();
    let cancelled = false;
    let activeLoadingTask: PDFDocumentLoadingTask | null = null;
    const targetAttachment = activeAttachment;
    const requestKey = activeKey;

    async function loadPdf() {
      try {
        let bytes = pdfBytesCacheRef.current.get(targetAttachment.id);
        if (!bytes) {
          const response = await fetch(targetAttachment.downloadUrl, {
            cache: "no-store",
            signal: controller.signal,
          });

          if (!response.ok) {
            const payload = await response.json().catch(() => ({}));
            let message =
              typeof payload?.detail === "string"
                ? payload.detail
                : "Unable to load PDF attachment.";

            if (response.status === 401) {
              message =
                "Your session has expired. Please refresh and sign in again to view this PDF.";
            } else if (response.status === 403) {
              message =
                "You do not have permission to preview this student's PDF attachment.";
            } else if (response.status === 404) {
              message =
                "The submitted PDF attachment could not be found on the server.";
            }
            throw new Error(message);
          }

          const buffer = await response.arrayBuffer();
          bytes = new Uint8Array(buffer);
          if (bytes.byteLength === 0) {
            throw new Error("The submitted PDF file is empty.");
          }
          pdfBytesCacheRef.current.set(targetAttachment.id, bytes);
        }

        if (cancelled) return;

        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        // Pass a copy so PDF.js worker transfer never mutates cached Uint8Array.
        const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
        activeLoadingTask = loadingTask;
        const doc = await loadingTask.promise;

        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const firstPage = await doc.getPage(1);
        const baseViewport = firstPage.getViewport({ scale: 1 });
        firstPage.cleanup();

        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        setLoadError(null);
        setLoadedDoc({
          key: requestKey,
          doc,
          numPages: doc.numPages,
          baseWidth: baseViewport.width || 612,
          baseHeight: baseViewport.height || 792,
        });
        setCurrentPage(1);
        setPageInput("1");
      } catch (err) {
        if (controller.signal.aborted || cancelled) return;
        setLoadError({
          key: requestKey,
          message:
            err instanceof Error
              ? err.message
              : "Failed to render the PDF preview.",
        });
      }
    }

    void loadPdf();

    return () => {
      cancelled = true;
      controller.abort();
      if (activeLoadingTask) {
        void activeLoadingTask.destroy().catch(() => {});
      }
    };
  }, [isOpen, activeAttachment, activeKey]);

  const activeDoc =
    loadedDoc && loadedDoc.key === activeKey ? loadedDoc : null;
  const activeError =
    loadError && loadError.key === activeKey ? loadError.message : null;
  const isLoading =
    isOpen && Boolean(activeAttachment) && !activeDoc && !activeError;

  const effectiveScale = useMemo(() => {
    if (zoomMode === "custom") {
      return customScale;
    }
    const baseW = activeDoc?.baseWidth ?? 612;
    const available = Math.max(240, containerWidth - 48);
    const computed = available / baseW;
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(computed.toFixed(3))));
  }, [zoomMode, customScale, activeDoc, containerWidth]);

  // Keep active page counter synchronized with vertical scrolling.
  useEffect(() => {
    if (!activeDoc || !scrollElement || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage = 0;
        let bestRatio = 0;

        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const attr = entry.target.getAttribute("data-page-number");
          const num = attr ? Number(attr) : 0;
          if (num >= 1 && entry.intersectionRatio >= bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestPage = num;
          }
        }

        if (bestRatio > 0 && bestPage >= 1) {
          setCurrentPage((prev) => (prev === bestPage ? prev : bestPage));
          setPageInput(String(bestPage));
        }
      },
      {
        root: scrollElement,
        threshold: [0.25, 0.5, 0.75],
      }
    );

    for (const node of pageRefs.current.values()) {
      observer.observe(node);
    }

    return () => observer.disconnect();
  }, [activeDoc, scrollElement]);

  const scrollToPage = useCallback(
    (targetPage: number) => {
      if (!activeDoc) return;
      const clamped = Math.min(activeDoc.numPages, Math.max(1, targetPage));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      const node = pageRefs.current.get(clamped);
      if (node) {
        node.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [activeDoc]
  );

  const handleDownloadCurrent = useCallback(() => {
    if (!activeAttachment) return;
    const cachedBytes = pdfBytesCacheRef.current.get(activeAttachment.id);
    if (cachedBytes) {
      const blob = new Blob([cachedBytes.slice().buffer], {
        type: "application/pdf",
      });
      const blobUrl = URL.createObjectURL(blob);
      blobUrlsRef.current.add(blobUrl);

      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = activeAttachment.original_filename || "assignment.pdf";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      window.setTimeout(() => {
        URL.revokeObjectURL(blobUrl);
        blobUrlsRef.current.delete(blobUrl);
      }, 1000);
      return;
    }

    window.location.assign(activeAttachment.downloadUrl);
  }, [activeAttachment]);

  const toggleFullscreen = useCallback(() => {
    const shell = modalShellRef.current;
    if (!shell) return;

    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => setIsFullscreen(false));
      return;
    }

    if (typeof shell.requestFullscreen === "function") {
      void shell.requestFullscreen().catch(() => {
        setIsFullscreen((prev) => !prev);
      });
      return;
    }

    setIsFullscreen((prev) => !prev);
  }, []);

  if (!isOpen || !activeAttachment) return null;

  const zoomPercent = Math.round(effectiveScale * 100);
  const pageNumbers = activeDoc
    ? Array.from({ length: activeDoc.numPages }, (_, index) => index + 1)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-modal-title"
      onClick={onClose}
    >
      <div
        ref={modalShellRef}
        onClick={(event) => event.stopPropagation()}
        className={`flex flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl ${
          isFullscreen
            ? "h-screen w-screen rounded-none"
            : "h-[94vh] w-full max-w-[1440px] rounded-2xl sm:rounded-3xl"
        }`}
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-xs font-bold text-red-700 ring-1 ring-red-200">
              PDF
            </span>
            <div className="min-w-0">
              <h2
                id="pdf-preview-modal-title"
                className="truncate text-sm font-bold text-slate-900 sm:text-base"
              >
                {activeAttachment.original_filename}
              </h2>
              <p className="truncate text-xs text-slate-500">
                {studentLabel} · {formatAttachmentSize(activeAttachment.file_size)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mobile view toggle between PDF and Evaluation */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileTab("pdf")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  mobileTab === "pdf"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                PDF Viewer
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("evaluate")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  mobileTab === "evaluate"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Evaluate
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowEvalPanel((prev) => !prev)}
              className="hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 lg:inline-flex"
            >
              {showEvalPanel ? "Hide Evaluation Panel" : "Show Evaluation Panel"}
            </button>

            <button
              type="button"
              onClick={handleDownloadCurrent}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              Download PDF
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </div>

        {/* Multi-Attachment Switcher */}
        {attachments.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 bg-slate-50 px-4 py-2 sm:px-6">
            <span className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Files ({attachments.length}):
            </span>
            {attachments.map((item) => {
              const selected = item.id === activeAttachment.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectAttachment(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    selected
                      ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700"
                  }`}
                >
                  <span className="max-w-[200px] truncate">
                    {item.original_filename}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* PDF Controls Toolbar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2 sm:px-6 ${
            mobileTab === "evaluate" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Page Navigation */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!activeDoc || currentPage <= 1}
              onClick={() => scrollToPage(currentPage - 1)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
              aria-label="Previous page"
            >
              Prev
            </button>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                const parsed = Number(pageInput);
                if (Number.isFinite(parsed)) {
                  scrollToPage(parsed);
                }
              }}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
            >
              <span>Page</span>
              <input
                type="number"
                min={1}
                max={activeDoc?.numPages ?? 1}
                value={pageInput}
                onChange={(event) => setPageInput(event.target.value)}
                onBlur={() => {
                  const parsed = Number(pageInput);
                  if (Number.isFinite(parsed) && parsed >= 1) {
                    scrollToPage(parsed);
                  } else {
                    setPageInput(String(currentPage));
                  }
                }}
                aria-label="Current page number"
                className="w-12 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
              />
              <span>of {activeDoc?.numPages ?? "—"}</span>
            </form>

            <button
              type="button"
              disabled={!activeDoc || currentPage >= activeDoc.numPages}
              onClick={() => scrollToPage(currentPage + 1)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
              aria-label="Next page"
            >
              Next
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!activeDoc || effectiveScale <= MIN_ZOOM}
              onClick={() => {
                setZoomMode("custom");
                setCustomScale(
                  Math.max(
                    MIN_ZOOM,
                    Number((effectiveScale - ZOOM_STEP).toFixed(2))
                  )
                );
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
              aria-label="Zoom out"
            >
              −
            </button>

            <span className="min-w-[54px] text-center text-xs font-semibold text-slate-700">
              {zoomPercent}%
            </span>

            <button
              type="button"
              disabled={!activeDoc || effectiveScale >= MAX_ZOOM}
              onClick={() => {
                setZoomMode("custom");
                setCustomScale(
                  Math.min(
                    MAX_ZOOM,
                    Number((effectiveScale + ZOOM_STEP).toFixed(2))
                  )
                );
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
              aria-label="Zoom in"
            >
              +
            </button>

            <button
              type="button"
              disabled={!activeDoc}
              onClick={() => setZoomMode("fit")}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                zoomMode === "fit"
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              Fit Width
            </button>
          </div>
        </div>

        {/* Main Split Body: PDF Viewer + Evaluation Form */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* PDF Scrollable Document Viewer */}
          <div
            ref={setScrollRef}
            className={`min-h-0 flex-1 overflow-auto bg-slate-200/80 p-4 sm:p-6 ${
              mobileTab === "evaluate" ? "hidden lg:block" : "block"
            }`}
          >
            {isLoading ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-3 text-center">
                <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Loading PDF preview...
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Fetching {activeAttachment.original_filename} securely
                  </p>
                </div>
              </div>
            ) : activeError ? (
              <div className="mx-auto mt-10 max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
                <p className="text-sm font-bold text-red-700">
                  Unable to display PDF
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {activeError}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      pdfBytesCacheRef.current.delete(activeAttachment.id);
                      setReloadNonce((prev) => prev + 1);
                    }}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Retry Preview
                  </button>
                  <a
                    href={activeAttachment.downloadUrl}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Download PDF
                  </a>
                </div>
              </div>
            ) : activeDoc ? (
              <div className="space-y-4 pb-8">
                {pageNumbers.map((pageNumber) => (
                  <PdfPageCanvas
                    key={`${activeDoc.doc.fingerprints[0] ?? activeKey}-p${pageNumber}`}
                    pdfDoc={activeDoc.doc}
                    pageNumber={pageNumber}
                    scale={effectiveScale}
                    baseWidth={activeDoc.baseWidth}
                    baseHeight={activeDoc.baseHeight}
                    scrollContainer={scrollElement}
                    registerPageRef={registerPageRef}
                  />
                ))}
              </div>
            ) : null}
          </div>

          {/* Integrated Evaluation Panel */}
          <aside
            className={`shrink-0 overflow-y-auto border-t border-slate-200 bg-white p-5 lg:w-[340px] lg:border-l lg:border-t-0 xl:w-[380px] ${
              mobileTab === "evaluate" ? "block flex-1 lg:flex-none" : "hidden"
            } ${showEvalPanel ? "lg:block" : "lg:hidden"}`}
          >
            <div className="mb-4 border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Faculty Evaluation
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Enter marks and feedback while reviewing the PDF.
              </p>
            </div>

            {evaluationError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
              >
                {evaluationError}
              </div>
            )}

            <form onSubmit={onSubmitEvaluation} className="space-y-4">
              <div>
                <label
                  htmlFor="preview-eval-marks"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Marks (out of {maxMarks}) *
                </label>
                <input
                  id="preview-eval-marks"
                  type="number"
                  min="0"
                  max={Number(maxMarks ?? 0)}
                  step="0.01"
                  required
                  value={marksValue}
                  onChange={(event) => onMarksChange(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>

              <div>
                <label
                  htmlFor="preview-eval-feedback"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Feedback
                </label>
                <textarea
                  id="preview-eval-feedback"
                  rows={5}
                  value={feedbackValue}
                  onChange={(event) => onFeedbackChange(event.target.value)}
                  placeholder="Give constructive feedback to the student"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>

              <div>
                <label
                  htmlFor="preview-eval-status"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Result status
                </label>
                <select
                  id="preview-eval-status"
                  value={statusValue}
                  onChange={(event) =>
                    onStatusChange(
                      event.target.value as "EVALUATED" | "RETURNED"
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                >
                  <option value="EVALUATED">Evaluated</option>
                  <option value="RETURNED">Return for revision</option>
                </select>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingEvaluation}
                  className="w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                >
                  {savingEvaluation ? "Saving..." : "Save evaluation"}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back to Evaluation Details
                </button>
              </div>
            </form>
          </aside>
        </div>
      </div>
    </div>
  );
}
