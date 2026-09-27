import React, { useState, useRef } from 'react';
import {
  FileText,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  FileSpreadsheet,
  FileCode,
  File
} from 'lucide-react';
import DocumentViewerModal from './DocumentViewerModal';

const DocumentCarousel = ({ documents = [] }) => {
  const [activeViewerDoc, setActiveViewerDoc] = useState(null);
  const [activePage, setActivePage] = useState(1);

  if (!documents || documents.length === 0) return null;

  const getDocIcon = (filename = '', mimeType = '') => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf' || mimeType.includes('pdf')) {
      return { icon: FileText, label: 'PDF', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' };
    }
    if (['doc', 'docx'].includes(ext) || mimeType.includes('word')) {
      return { icon: FileText, label: 'DOC', color: '#2563eb', bg: 'rgba(37, 99, 235, 0.12)' };
    }
    if (['ppt', 'pptx'].includes(ext) || mimeType.includes('presentation')) {
      return { icon: FileCode, label: 'PPT', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)' };
    }
    if (['xls', 'xlsx', 'csv'].includes(ext) || mimeType.includes('sheet') || mimeType.includes('csv')) {
      return { icon: FileSpreadsheet, label: 'XLS', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)' };
    }
    return { icon: File, label: ext.toUpperCase() || 'FILE', color: 'var(--text-secondary)', bg: 'var(--bg-surface-secondary)' };
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '';
    if (typeof bytes === 'string') return bytes;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleOpenDoc = (url) => {
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div style={{ marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {documents.map((doc, docIndex) => {
        const pages = Array.isArray(doc.pages) && doc.pages.length > 0 ? doc.pages : [];
        const hasPages = pages.length > 0;
        const totalPages = doc.pageCount || pages.length;
        const { icon: DocIcon, label, color, bg } = getDocIcon(doc.filename, doc.mimeType);
        const scrollRef = useRef(null);

        const scrollLeft = () => {
          if (scrollRef.current) scrollRef.current.scrollBy({ left: -220, behavior: 'smooth' });
        };

        const scrollRight = () => {
          if (scrollRef.current) scrollRef.current.scrollBy({ left: 220, behavior: 'smooth' });
        };

        return (
          <div
            key={doc._id || docIndex}
            style={{
              backgroundColor: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-subtle-gray)',
              borderRadius: '14px',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-sm)'
            }}
          >
            {/* Document Header Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                borderBottom: '1px solid var(--border-subtle-gray)',
                background: 'var(--bg-surface-elevated)'
              }}
            >
              <div
                onClick={() => {
                  setActiveViewerDoc(doc);
                  setActivePage(1);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, cursor: 'pointer' }}
              >
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <DocIcon size={18} color={color} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: '700',
                      color: 'var(--text-primary)',
                      display: 'block',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                    title={doc.filename}
                  >
                    {doc.filename || 'Document.pdf'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    <span>{label}</span>
                    {hasPages && (
                      <>
                        <span>·</span>
                        <span>{totalPages} {totalPages === 1 ? 'Page' : 'Pages'}</span>
                      </>
                    )}
                    {doc.size > 0 && (
                      <>
                        <span>·</span>
                        <span>{formatFileSize(doc.size)}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions & Scroll Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {hasPages && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveViewerDoc(doc);
                      setActivePage(1);
                    }}
                    className="btn-secondary"
                    style={{ padding: '5px 10px', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                    title="Open Document Viewer"
                  >
                    <Maximize2 size={13} />
                    <span>View</span>
                  </button>
                )}

                {doc.url && (
                  <button
                    type="button"
                    onClick={() => handleOpenDoc(doc.url)}
                    className="btn-secondary"
                    style={{ padding: '5px 8px', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                    title="Open in new tab"
                  >
                    <ExternalLink size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* LinkedIn-Style Horizontal Page Preview Cards */}
            {hasPages ? (
              <div style={{ position: 'relative', padding: '12px 14px' }}>
                {/* Horizontal Scrolling Pages Container */}
                <div
                  ref={scrollRef}
                  style={{
                    display: 'flex',
                    gap: '12px',
                    overflowX: 'auto',
                    paddingBottom: '6px',
                    scrollBehavior: 'smooth',
                    WebkitOverflowScrolling: 'touch',
                    scrollbarWidth: 'thin'
                  }}
                >
                  {pages.map((p, idx) => {
                    const pageNumber = p.pageNumber || idx + 1;
                    const preview = p.previewUrl || p.url;

                    return (
                      <div
                        key={pageNumber}
                        onClick={() => {
                          setActiveViewerDoc(doc);
                          setActivePage(pageNumber);
                        }}
                        style={{
                          flexShrink: 0,
                          width: '160px',
                          height: '210px',
                          backgroundColor: '#ffffff',
                          borderRadius: '10px',
                          border: '1px solid var(--border-medium)',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                          overflow: 'hidden',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          position: 'relative',
                          transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = 'translateY(-3px)';
                          e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.12)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'translateY(0)';
                          e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';
                        }}
                        title={`Click to view Page ${pageNumber}`}
                      >
                        {/* Page Image */}
                        <div style={{ flex: 1, overflow: 'hidden', backgroundColor: '#fafafa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {preview ? (
                            <img
                              src={preview}
                              alt={`Page ${pageNumber}`}
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', color: '#6b7280' }}>
                              <FileText size={28} color="#ef4444" />
                              <span style={{ fontSize: '0.75rem', fontWeight: '600' }}>Page {pageNumber}</span>
                            </div>
                          )}
                        </div>

                        {/* Page Badge Footer */}
                        <div
                          style={{
                            padding: '4px 8px',
                            backgroundColor: 'rgba(0, 0, 0, 0.75)',
                            color: '#ffffff',
                            fontSize: '0.68rem',
                            fontWeight: '700',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                        >
                          <span>PAGE {pageNumber}</span>
                          <span style={{ opacity: 0.8, fontSize: '0.62rem' }}>of {totalPages}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Left / Right Scroll overlay controls if multiple pages */}
                {pages.length > 2 && (
                  <>
                    <button
                      type="button"
                      onClick={scrollLeft}
                      style={{
                        position: 'absolute',
                        left: '6px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(0,0,0,0.65)',
                        border: 'none',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                        zIndex: 5
                      }}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={scrollRight}
                      style={{
                        position: 'absolute',
                        right: '6px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(0,0,0,0.65)',
                        border: 'none',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                        zIndex: 5
                      }}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
              </div>
            ) : (
              /* Fallback for documents without multi-page preview */
              <div
                onClick={() => {
                  if (doc.url) handleOpenDoc(doc.url);
                }}
                style={{
                  padding: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  cursor: doc.url ? 'pointer' : 'default'
                }}
              >
                <FileText size={32} color={color} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                    {doc.filename || 'Document'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Click to open original document
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Interactive Document Viewer Modal */}
      {activeViewerDoc && (
        <DocumentViewerModal
          document={activeViewerDoc}
          initialPage={activePage}
          onClose={() => setActiveViewerDoc(null)}
        />
      )}
    </div>
  );
};

export default DocumentCarousel;
